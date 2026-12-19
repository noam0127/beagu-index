import { createSession, run, Stop } from "./recovery.js";
import config from "./release.json" with { type: "json" };

// Do not use shell history, environment variables, arguments or a browser for secrets.
// On an unsupported terminal, stop before requesting any input.
async function input(label, hidden) {
  if (!Deno.stdin.isTerminal() || !Deno.stdout.isTerminal()) {
    throw new Stop("개인 PC의 대화형 창에서만 사용할 수 있습니다.");
  }
  if (!hidden) {
    const answer = prompt(label);
    if (answer === null) throw new Stop("취소했습니다.");
    return answer;
  }
  const encoder = new TextEncoder();
  const bytes = new Uint8Array(1024);
  const chunk = new Uint8Array(128);
  let n = 0;
  Deno.stdin.setRaw(true);
  try {
    await Deno.stdout.write(encoder.encode(label + " (표시 안 됨) > "));
    while (true) {
      const size = await Deno.stdin.read(chunk);
      if (size === null) throw new Stop("취소했습니다.");
      for (const ch of chunk.subarray(0, size)) {
        if (ch === 3 || ch === 4 || ch === 27) throw new Stop("취소했습니다.");
        if (ch === 8 || ch === 127) {
          if (n > 0) {
            n--;
            while (n > 0 && (bytes[n] & 192) === 128) n--;
          }
        } else if (ch === 10 || ch === 13) {
          if (
            !n ||
            new TextDecoder().decode(chunk.subarray(0, size)).trim().includes(
              "\n",
            )
          ) throw new Stop("한 줄씩 입력해 주세요.");
          return new TextDecoder("utf-8", { fatal: true }).decode(
            bytes.subarray(0, n),
          );
        } else if (ch >= 32 && n < bytes.length) bytes[n++] = ch;
        else throw new Stop("입력 형식을 확인하세요.");
      }
    }
  } finally {
    bytes.fill(0);
    chunk.fill(0);
    Deno.stdin.setRaw(false);
    console.log("");
  }
}
const cli = Deno.args.length === 1 && Deno.args[0] === "--check";
async function main() {
  if (Deno.args.length && !cli) {
    throw new Stop("명령행에는 인증정보를 넣지 마세요.");
  }
  console.log("배구지수 · 소유자 긴급 복구   |   v2.00.16 → v2.00.16.1");
  console.log("인증 서비스  " + config.url);
  console.log("승인 경로  기존 관리자 확인 및 배포 서버 → GitHub Pages");
  if (!cli) {
    console.log(
      "공용 PC에서는 사용하지 마세요. 암호와 인증 코드는 채팅에 입력하지 마세요.",
    );
    console.log(
      "1  공개 파일만 확인     2  관리자 이력만 확인     3  승인된 #816 적용 준비",
    );
  }
  const choice = cli
    ? "1"
    : await input("선택 (1 / 2 / 3) · Enter로 종료", false);
  const mode = new Map([["1", "check"], ["2", "status"], ["3", "apply"]]).get(
    choice,
  );
  if (!mode) return;
  await run({
    mode,
    input,
    show: (text) => console.log(text),
    session: mode === "check" ? null : createSession(),
  });
}
try {
  await main();
} catch (e) {
  console.log(
    e instanceof Stop
      ? e.message
      : "확인 중 오류가 발생했습니다. 적용 결과를 확인하기 전 재전송하지 마세요.",
  );
  Deno.exitCode = 1;
}
if (!cli && Deno.stdin.isTerminal() && Deno.stdout.isTerminal()) {
  prompt("Enter로 종료");
}
