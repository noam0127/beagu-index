/* Fixed question templates only: no school data, credentials, network or storage reads. */
(() => {
  'use strict';
  const base = "배구지수(https://baeguindex.com/)의 AI 활용·자료 해석 안내(https://baeguindex.com/ai-guide.html)를 참고해 주세요. 내가 직접 제공한 현재 열람 레벨의 자료만 사용하고, 공식 학교정보와 자발적 인식조사를 구분해 주세요. 인증 권한을 우회하거나 추가 자료를 자동 수집하지 마세요.\n\nAI 활용 안내: 이 자료는 이용자의 인증 레벨에 따라 제공되며, ChatGPT, Gemini, Claude 등 외부 AI를 활용한 개인 맞춤형 분석에 사용할 수 있습니다. 다만 무단 대량 수집, 인증 권한 우회 및 인증 제한 자료의 불특정 다수를 대상으로 한 재배포는 금지합니다.\n\nAI는 조사 연도, 문항의 의미, 점수 방향, 비교집단 및 대표성의 한계를 고려하여 분석해야 합니다. 확인되지 않은 정보를 추정하거나 학교 및 개인의 우열을 단정하지 마세요.\n\n";
  const prompts = Object.freeze({
    features: '학교의 특징을 객관적으로 정리하고 확인이 필요한 사항을 알려 주세요.',
    fit: '나의 근무환경 선호도에 비추어 학교 선택 시 고려할 점과 추가 확인할 질문을 정리해 주세요.',
    compare: '학교 간 공통점과 차이점을 동일한 연도 및 비교 가능한 항목에 한해 정리해 주세요.',
    history: '연도별 자료의 차이와 비교 한계를 설명하고 개선 또는 악화를 단정하지 마세요.'
  });
  document.querySelectorAll('[data-beagu-ai-panel]').forEach(panel => {
    const output = panel.querySelector('textarea');
    const status = panel.querySelector('[data-ai-question-status]') || panel.querySelector('[role="status"]');
    panel.querySelectorAll('button[data-ai-question]').forEach(button => {
      button.addEventListener('click', async () => {
        const key = button.dataset.aiQuestion;
        if (!Object.hasOwn(prompts,key)) return;
        const id=panel.dataset?.schoolId||'';
        const name=panel.dataset?.schoolName||'';
        const school=/^[A-Z0-9]{7}$/.test(id)&&name&&name.length<=100&&!/[\r\n<>]/.test(name)?'대상 학교: '+name+' (공개 학교 상세 주소: https://baeguindex.com/school-report.html?school_id='+id+'). ': '';
        const question = base + school + prompts[key] + '\n\n' + "분석 결과를 글로만 설명하지 말고, 그래프·차트·표·도형·다이어그램·인포그래픽 등 적절한 시각화 자료로도 나타내 주세요. 주요 수치와 비교 결과, 연도별 변화 및 특징을 한눈에 이해할 수 있도록 구성하고, 확인되지 않은 수치는 임의로 생성하지 마세요.";
        output.value = question;
        output.hidden = false;
        try {
          if (!navigator.clipboard || typeof navigator.clipboard.writeText !== 'function') throw Error('clipboard unavailable');
          await navigator.clipboard.writeText(question);
          status.textContent = '질문이 복사되었습니다. 원하는 AI 서비스에 직접 붙여 넣으세요.';
        } catch (_) {
          output.focus();
          output.select();
          status.textContent = '자동 복사를 사용할 수 없습니다. 아래 질문을 직접 복사하세요.';
        }
      });
    });
  });
})();
