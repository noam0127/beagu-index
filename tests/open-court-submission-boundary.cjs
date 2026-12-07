// Local PostgreSQL fixture only; accepts an already-installed @electric-sql/pglite module path.
// Synthetic identifiers, rules and aggregates here are not a production ledger definition.
const assert = require('node:assert/strict');
const {PGlite} = require(process.argv[2] || '@electric-sql/pglite');

async function main() {
  const {processOpenCourtSubmissionBoundary: run} = await import('../supabase/functions/_shared/open-court-submission-boundary.mjs');
  const db = new PGlite();
  const rows = async (conn, sql, args = []) => (await conn.query(sql, args)).rows;
  let heavy = 0;
  let inject = '';
  try {
    await db.exec(`
      create table arrivals(pos int generated always as identity primary key, k text not null,
                            school text not null, yes_value boolean not null, valid boolean not null);
      create table withdrawn(k text primary key);
      create table school_consent(school text primary key, allowed boolean not null);
      create view first_valid as select distinct on(a.k) a.* from arrivals a where valid
        and not exists(select from withdrawn w where w.k=a.k) order by a.k, a.pos;
      create table editions(id int generated always as identity primary key);
      create table members(edition int references editions, pos int, k text, school text, yes_value boolean,
                           primary key(edition,k));
      create table head(id int primary key, active int, cp_edition int, cp_pos int, cp_total int, hold boolean);
      insert into school_consent values ('A',true),('B',true),('N',true);
      create view visible as select m.* from members m join head h on h.active=m.edition
        join school_consent c on c.school=m.school and c.allowed
        where not exists(select from withdrawn w where w.k=m.k);
    `);
    const scalar = async (sql, args) => Object.values((await rows(db, sql, args))[0])[0];
    const seed = async total => {
      await db.exec('truncate arrivals,withdrawn,members,editions,head restart identity; update school_consent set allowed=true');
      await db.query(`insert into arrivals(k,school,yes_value,valid)
        select 's'||i,case when i%2=0 then 'A' else 'B' end,i%2=0,true from generate_series(1,$1::int) i`, [total]);
      await db.exec('insert into editions default values');
      await db.exec('insert into members select 1,pos,k,school,yes_value from first_valid');
      await db.query('insert into head values(1,1,1,$1,$1,false)', [total]);
      heavy = 0;
      inject = '';
    };
    const arrive = (k, school = 'A', yes = true, valid = true) =>
      db.query('insert into arrivals(k,school,yes_value,valid) values($1,$2,$3,$4)', [k, school, yes, valid]);
    const counts = async () => {
      const result = (await rows(db, 'select count(*) filter(where yes_value)::int y,count(*)::int n,count(distinct school)::int schools from visible'))[0];
      return [result.y, result.n, result.schools];
    };
    const authority = {transaction: fn => db.transaction(async sql => {
      const [h] = await rows(sql, 'select * from head where id=1 for update');
      return fn({
        lockApprovedCheckpoint: async () => ({approvedEdition: String(h.active), checkpoint: h.cp_edition == null ? null :
          {edition: String(h.cp_edition), cursor: String(h.cp_pos), total: h.cp_total}}),
        readVerifiedWindow: async ({checkpoint, limit}) => {
          // Certify both set differences and count. A retroactive revocation, rekey, or drift
          // in an already-consumed prefix invalidates its applicability; never silently rebase.
          const [proof] = await rows(sql, `with prefix as (select pos,k from first_valid where pos<=$1),
            bound as (select pos,k from members where edition=$2),
            drift as ((select * from prefix except select * from bound)
                      union all (select * from bound except select * from prefix))
            select (select count(*) from prefix)=$3 and not exists(select from drift) ok,
                   coalesce((select max(pos) from arrivals),0) horizon`,
            [Number(checkpoint.cursor), Number(checkpoint.edition), checkpoint.total]);
          if (!proof.ok) return null;
          const entries = (await rows(sql, 'select pos,k from first_valid where pos>$1 and pos<=$2 order by pos limit $3',
            [Number(checkpoint.cursor), proof.horizon, limit])).map((e, i) => ({key: e.k, cursor: String(e.pos), total: checkpoint.total+i+1}));
          if (inject === 'duplicate-window' && entries.length > 1) entries[1].key = entries[0].key;
          return {edition: checkpoint.edition, baseCursor: checkpoint.cursor, baseTotal: checkpoint.total,
            snapshot: String(proof.horizon), entries};
        },
        publishThrough: async ({expectedEdition, snapshot, boundary}) => {
          heavy++;
          if (h.hold) return {held: true};
          assert.equal(String(h.active), expectedEdition);
          assert.ok(Number(boundary.cursor) <= Number(snapshot));
          const [e] = await rows(sql, 'insert into editions default values returning id');
          await sql.query('insert into members select $1,pos,k,school,yes_value from first_valid where pos<=$2',
            [e.id, Number(boundary.cursor)]);
          assert.equal((await rows(sql, 'select count(*)::int n from members where edition=$1', [e.id]))[0].n, boundary.total);
          const result = await sql.query('update head set active=$1 where id=1 and active=$2 and not hold', [e.id, h.active]);
          assert.equal(result.affectedRows, 1);
          if (inject === 'register-failure') throw new Error('fixture register failure');
          return {edition: String(e.id)};
        },
        bindCheckpoint: async ({previous, edition, boundary}) => {
          if (inject === 'checkpoint-conflict') return false;
          return (await sql.query(`update head set cp_edition=$1,cp_pos=$2,cp_total=$3 where id=1
             and active=$1 and cp_edition=$4 and cp_pos=$5 and cp_total=$6`,
            [Number(edition), Number(boundary.cursor), boundary.total, Number(previous.edition), Number(previous.cursor), previous.total])).affectedRows === 1;
        }
      });
    })};
    const status = async () => (await run(authority)).status;
    const ed = () => scalar('select count(*)::int from editions');
    const checkPoint = () => scalar('select cp_total from head');

    assert.equal((await run()).status, 'AWAITING_SUBMISSION_EVIDENCE');
    await seed(998);
    await db.exec('update head set cp_edition=null');
    assert.equal(await status(), 'AWAITING_SUBMISSION_EVIDENCE');
    assert.equal(heavy, 0);
    await db.exec('update head set cp_edition=2');
    assert.equal(await status(), 'AWAITING_SUBMISSION_EVIDENCE');
    assert.equal(heavy, 0);

    await seed(998);
    await arrive('s1');                              // prior-edition replay
    await arrive('invalid','A',true,false);          // invalid synthetic row
    await arrive('pending-revoked');
    await db.exec("insert into withdrawn values ('pending-revoked')");
    await arrive('same-school');
    await arrive('same-school');                     // same logical submission observed twice
    assert.equal(await status(), 'BELOW_SUBMISSION_BOUNDARY');
    assert.deepEqual(await counts(), [499,998,2]);    // incumbent stays visible
    assert.equal(heavy, 0);
    await arrive('new-school','N',false);
    await arrive('tail-1001');                       // must stay for the following boundary
    inject = 'duplicate-window';
    assert.equal(await status(), 'AWAITING_SUBMISSION_EVIDENCE');
    assert.equal(heavy, 0);
    inject = '';
    await db.exec('update head set hold=true');
    assert.equal(await status(), 'PUBLICATION_HELD');
    assert.equal(await ed(), 1);
    assert.equal(await checkPoint(), 998);
    await db.exec('update head set hold=false');

    for (const failure of ['register-failure', 'checkpoint-conflict']) {
      inject = failure;
      await assert.rejects(status, failure==='register-failure' ? /fixture register failure/ : /CHECKPOINT_CONFLICT/);
      assert.equal(await ed(), 1);
      assert.equal(await checkPoint(), 998);
      assert.deepEqual(await counts(), [499,998,2]);
    }
    inject = '';
    const winners = await Promise.all([status(),status()]);
    assert.deepEqual(winners.sort(), ['BELOW_SUBMISSION_BOUNDARY','PUBLISHED']);
    assert.equal(await ed(), 2);
    assert.equal(await checkPoint(), 1000);
    assert.deepEqual(await counts(), [500,1000,3]);
    assert.equal(await scalar("select count(*)::int from visible where k='tail-1001'"), 0);
    const atBoundary = heavy;
    assert.equal(await status(), 'BELOW_SUBMISSION_BOUNDARY');
    assert.equal(heavy, atBoundary);
    await db.exec("update school_consent set allowed=false where school='N'");
    assert.deepEqual(await counts(), [500,999,2]);   // first read after withdrawal, without new edition
    assert.equal(await ed(), 2);
    await db.exec("insert into withdrawn values('s1')");
    assert.equal(await status(), 'AWAITING_SUBMISSION_EVIDENCE');
    assert.equal(heavy, atBoundary);

    await seed(999);
    await arrive('only-1000','N',false);
    assert.deepEqual(await run(authority), {status:'PUBLISHED', total:1000});
    assert.equal(await ed(), 2);
    assert.equal(heavy, 1);
    assert.deepEqual(await counts(), [499,1000,3]);

    await seed(1500);
    await db.exec(`insert into arrivals(k,school,yes_value,valid)
      select 'next'||i,'A',false,true from generate_series(1,499) i`);
    assert.equal(await status(), 'BELOW_SUBMISSION_BOUNDARY');
    assert.equal(heavy, 0);
    await arrive('at-2000');
    await arrive('tail-2001');
    assert.deepEqual(await run(authority), {status:'PUBLISHED', total:2000});
    assert.equal(await scalar("select count(*)::int from visible where k='tail-2001'"), 0);
    await db.exec(`insert into arrivals(k,school,yes_value,valid)
      select 'last'||i,'B',false,true from generate_series(1,999) i`);
    assert.deepEqual(await run(authority), {status:'PUBLISHED', total:3000});
    assert.equal(await scalar("select count(*)::int from visible where k='tail-2001'"), 1);
    assert.equal(await checkPoint(), 3000);
    assert.equal(await ed(), 3);
    process.stdout.write('PASS: unbound/mismatched evidence, unique first-valids, 999/1000/1001, previous and new school, consent/withdrawal, hold, two rollbacks, competing attempts, 1500/2000/2001/3000, cutoff carryover\n');
  } finally {
    await db.close();
  }
}

main().catch(error => {console.error(error); process.exitCode=1;});
