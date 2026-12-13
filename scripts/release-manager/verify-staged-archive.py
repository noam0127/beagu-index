"""Check the approved builder against isolated synthetic sites. Never import its modules."""
import ast
import json
import sys
import tempfile
from pathlib import Path

PAGES = ("postit.html", "teacher-class-diary.html", "teacher-class-diary-entry.html",
         "teacher-class-diary-play.html")
FORBIDDEN = ("assets/class-diary", "js/postit-check.js", "js/class-diary-check.js",
             "styles/postit-check.css", "styles/class-diary-check.css", "js/challenge-level3-v1.js",
             "js/challenge-member-auth-v1.js", "js/beagu-admin-members-v1.js",
             "supabase/functions/beagu-postit-api-v1", "supabase/functions/class-diary-check",
             "supabase/functions/beagu-admin-members-v1")


def require(condition, message):
    if not condition:
        raise ValueError(message)


def one(nodes, message):
    matches = list(nodes)
    require(len(matches) == 1, message)
    return matches[0]


def same(node, source):
    return ast.dump(node) == ast.dump(ast.parse(source).body[0])


def guard_code(stage, base):
    """Only the two allowlisted loop shapes, with literal paths, can be exercised."""
    stage_tree = ast.parse(stage)
    base_tree = ast.parse(base)

    def required_top(tree, statement):
        one((s for s in tree.body if same(s, statement)), "builder wiring: " + statement)

    required_top(stage_tree, "ROOT = Path(__file__).resolve().parents[1]")
    required_top(stage_tree, 'spec = importlib.util.spec_from_file_location("existing_worker", ROOT / "scripts/release-manager/worker.py")')
    required_top(stage_tree, "old = importlib.util.module_from_spec(spec)")
    required_top(stage_tree, "spec.loader.exec_module(old)")
    required_top(base_tree, "ROOT = pathlib.Path(__file__).resolve().parents[2]")
    required_top(base_tree, 'OUTPUT = ROOT / "_release_site"')
    required_top(stage_tree, "def need(ok, msg):\n if not ok:\n  raise ValueError(msg)")
    function = one((n for n in stage_tree.body if isinstance(n, ast.FunctionDef) and n.name == "main"), "missing staged entry point")
    branch = function.body[-1]
    while isinstance(branch, ast.If) and ast.unparse(branch.test) != "op == 'build'":
        branch = branch.orelse[0] if len(branch.orelse) == 1 else None
    require(isinstance(branch, ast.If), "missing build route")
    calls = [i for i, s in enumerate(branch.body) if same(s, "old.build()")]
    require(len(calls) == 1 and same(branch.body[calls[0]+1], "site = old.OUTPUT"), "archive output mismatch")
    loops = branch.body[-2:]
    require(all(isinstance(s, ast.For) for s in loops) and calls[0] < len(branch.body)-2,
            "retirement checks must finish the build before upload")
    pages, paths = loops
    statements = [
        ('name', pages, ['page = (site/name).read_text(encoding="utf8")',
                         'need("종료된 서비스입니다" in page and "<script" not in page.lower() and "<form" not in page.lower(), "retired_page")']),
        ('pattern', paths, ['need(not list(site.glob(pattern)), "retired_public_path")']),
    ]
    for variable, loop, required in statements:
        require(isinstance(loop.target, ast.Name) and loop.target.id == variable and not loop.orelse,
                "unexpected retirement loop")
        require(isinstance(loop.iter, ast.Tuple) and bool(loop.iter.elts) and
                all(isinstance(n, ast.Constant) and isinstance(n.value, str) and n.value and
                    not Path(n.value).is_absolute() and ".." not in Path(n.value).parts
                    for n in loop.iter.elts), "expected literal archive-relative paths")
        require(len(loop.body) == len(required) and all(same(node, src) for node, src in zip(loop.body, required)),
                "missing executable retirement assertion")
    # This compiled fragment can read only the synthetic site using the two exact operations above.
    return compile(ast.Module(body=loops, type_ignores=[]), "<reviewed retirement checks>", "exec")


def exercise(stage, base):
    code = guard_code(stage, base)

    def validate(site):
        exec(code, {"__builtins__": {"list": list}, "site": site, "need": require})

    def must_reject(site, error):
        try:
            validate(site)
        except ValueError as exc:
            require(str(exc) == error, "unexpected fixture rejection")
        else:
            raise ValueError("staged publisher accepted invalid archive: " + error)

    with tempfile.TemporaryDirectory() as tmp:
        site = Path(tmp)
        notice = "<p>종료된 서비스입니다</p>"
        for page in PAGES:
            (site / page).write_text(notice)
        validate(site)
        for page in PAGES:
            for invalid in ("<p>active</p>", notice + "<ScRiPt>", notice + "<FORM>"):
                (site / page).write_text(invalid)
                must_reject(site, "retired_page")
            (site / page).write_text(notice)
        for name in FORBIDDEN:
            entry = site / name
            entry.parent.mkdir(parents=True, exist_ok=True)
            entry.touch()
            must_reject(site, "retired_public_path")
            entry.unlink()
        validate(site)


if __name__ == "__main__":
    # A sibling import is explicit because the verifier runs under python -I.
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from archive_controller_workflow import classify
    bundle = json.load(sys.stdin)
    kind = classify(bundle["workflow"])
    if len(sys.argv) == 2 and sys.argv[1] == "--classify":
        print(kind)
    else:
        require(kind == "staged", "expected staged publisher")
        exercise(bundle["stage"], bundle["base"])
        print("PASS reviewed staged publisher and retired archive fixtures")
