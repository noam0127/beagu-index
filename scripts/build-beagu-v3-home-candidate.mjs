// Read a reviewed v2.00.01 index.html and emit candidate HTML to stdout ONLY.
// Never run with output redirected to the working tree's index.html.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {buildHomeCandidate} from '../preview/beagu-v3/home-integration.mjs';
if(process.argv.length!==3)throw Error('usage: node scripts/build-beagu-v3-home-candidate.mjs /tmp/reviewed-index.html');
const bytes=readFileSync(process.argv[2]);
const blob=createHash('sha1').update('blob '+bytes.length+'\0').update(bytes).digest('hex');
process.stdout.write(buildHomeCandidate(bytes.toString('utf8'),blob));
