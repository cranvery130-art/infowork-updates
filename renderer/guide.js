// © 2026 양쌤스튜디오 (https://yangssaem.com/) · 만든 곳 표시를 지우지 말아 주세요.
/* 활용 안내창: 처음 열 때 한 번 뜨고, 위쪽 "가이드" 버튼으로 언제든 다시 봐요. */
(function () {
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // 화면 대시보드 그림: 실제 화면을 작게 그리고 번호를 붙여요.
  function dashboard(opt) {
    const nav = opt.cloud && !opt.isOwner
      ? ['내가 맡은 대장']
      : opt.custom ? ['(넣은 서식) 대장 1', '(넣은 서식) 대장 2', '＋ 대장 추가'] : ['휴대용 매체 등록', '분리 저장매체 등록', '정기 점검', '반출·입', '불용·재사용 확인서', '정보시스템(IP)', '불법촬영카메라 점검'];
    return `<div class="g-dash" aria-hidden="true">
      <div class="g-top"><b>정보업무 프로그램</b><span class="g-btn">가이드</span><i class="g-n" style="left:150px;top:4px">1</i><span class="g-right">학교명 · 저장 위치</span></div>
      <div class="g-body">
        <div class="g-side"><i class="g-n" style="right:6px;top:6px">2</i>
          <div class="g-item on">홈</div>${nav.map((n) => `<div class="g-item">${esc(n)}</div>`).join('')}
          <div class="g-item set">${opt.cloud ? '설정 · 공유 권한' : '설정 · 백업'}</div><i class="g-n" style="right:6px;bottom:6px">6</i></div>
        <div class="g-main">${opt.custom ? `
          <div class="g-h">내 대장</div>
          <div class="g-cards">
            <div class="g-card"><b>대장 서식 넣기</b><span>엑셀·한글 파일을 끌어다 놓기</span></div>
            <div class="g-card"><b>내 대장</b><span>3건 · 새로 쓰기</span></div>
            <i class="g-n" style="right:4px;top:-8px">3</i>
          </div>` : `
          <div class="g-h">오늘 챙길 일</div>
          <div class="g-cards">
            <div class="g-card warn"><b>정기 점검</b><span>아직 안 함</span></div>
            <div class="g-card"><b>반출 중</b><span>1건 · 3일째</span></div>
            <div class="g-card warn"><b>불법촬영카메라</b><span>이번 학기 점검 전</span></div>
            <i class="g-n" style="right:4px;top:-8px">3</i>
          </div>`}
          <div class="g-h">대장 화면</div>
          <div class="g-ledger"><span class="g-act">인쇄 · PDF · 엑셀</span><span class="g-act pri">새로 쓰기</span><i class="g-n" style="right:4px;top:-8px">5</i>
            <table><tr><th>일자</th><th>장비명</th><th>취급자</th><th>사유</th></tr><tr class="g-old"><td>12. 1.</td><td>USB</td><td>김○○</td><td>연수</td></tr><tr class="g-edit"><td>12. 4.</td><td>노트북</td><td></td><td></td></tr></table>
            <i class="g-n" style="left:4px;bottom:4px">4</i></div>
        </div>
      </div>
    </div>`;
  }

  function legend(opt) {
    const items = [
      ['가이드', '이 안내를 언제든 다시 열어요.'],
      ['대장 메뉴', opt.cloud && !opt.isOwner ? '관리자가 권한을 준 대장만 보여요.' : '종이 관리대장 하나가 메뉴 하나예요. 숫자는 지금 기록 수예요.'],
      opt.custom ? ['대장 만들기', '학교에서 쓰는 대장 서식(엑셀 .xlsx, 한글 .hwp·.hwpx)을 넣으면 표 제목과 칸 이름을 읽어 대장을 만들어요. 칸 이름·종류는 만들기 전에 고칠 수 있어요.'] : ['오늘 챙길 일', '이번 학기 점검을 했는지, 반출하고 안 돌아온 매체가 있는지 알려 줘요. 노란색·빨간색이면 할 일이 있어요.'],
      ['파란 줄에 적기', '"새로 쓰기"를 누르면 종이 서식과 같은 표가 나와요. 파란 줄에 칸 순서대로 적고 저장해요. 칸을 누르면 작성법이 위에 떠요.'],
      ['인쇄 · PDF · 엑셀', '종이 서식과 같은 모양으로 뽑아 서명하거나 파일로 보관해요.'],
      [opt.cloud ? '설정 · 공유 권한' : '설정 · 백업', opt.cloud ? '대장마다 선생님 구글 계정에 권한을 주고 회수해요. 담당자가 바뀌면 여기서 인계해요.' : opt.custom ? '학교명·관리자 이름, 대장 관리(순서·숨기기·칸 고치기·원본 서식 열기), 백업 파일, 기록 정리를 해요.' : '학교명·관리자 이름, 전자서명할 사람 등록, 백업 파일, 기록 정리, 구글 공유판 주소를 적어요.'],
    ];
    return `<ol class="g-legend">${items.map(([k, v], i) => `<li><i class="g-n s">${i + 1}</i><div><b>${esc(k)}</b><p>${esc(v)}</p></div></li>`).join('')}</ol>`;
  }

  function pages(opt) {
    const list = [];
    list.push({ title: '화면 한눈에 보기', html: `<div class="g-grid">${dashboard(opt)}${legend(opt)}</div><p class="copy">만든 곳: 양쌤스튜디오 · <a href="https://yangssaem.com/">yangssaem.com</a></p>` });
    if (opt.cloud && !opt.isOwner) {
      list.push({ title: '맡은 대장 적는 순서', html: `<div class="g-steps">${[
        ['링크로 들어와요', '카톡으로 받은 링크를 누르고, 권한을 받은 구글 계정으로 로그인해요.'],
        ['새로 쓰기', '대장 화면 오른쪽 위 "새로 쓰기"를 눌러요.'],
        ['파란 줄에 적기', '종이 서식처럼 생긴 표의 파란 줄에 칸 순서대로 적어요. * 표시 칸은 꼭 적어요.'],
        ['저장', '저장을 누르면 관리자도 바로 볼 수 있어요. 잘못 적었으면 목록에서 "수정"을 눌러요.'],
      ].map(stepCard).join('')}</div><p class="muted">일이 끝나면 관리자가 권한을 회수해요. 그 뒤에는 링크를 눌러도 열리지 않아요.</p>` });
      return list;
    }
    if (opt.custom) {
      list.push({ title: '대장 만드는 순서', html: `<div class="g-steps">${[
        ['서식 넣기', '홈의 넣는 곳이나 왼쪽 <b>＋ 대장 추가</b>에 학교 대장 서식 파일을 끌어다 놓거나 [파일 고르기]로 골라요. 엑셀(.xlsx)·한글(.hwp, .hwpx)을 읽어요.'],
        ['칸 확인', '읽어 온 <b>대장 이름</b>과 <b>칸 이름</b>을 확인해요. 칸 종류(글·날짜·숫자·고르기·연번·서명)를 고르고, 필요 없는 칸은 빼요. 아래 미리보기가 인쇄 모양이에요.'],
        ['적기', '대장의 <b>새로 쓰기</b>를 누르면 서식과 같은 표가 나와요. 파란 줄에 적고 저장해요. 엑셀로 적던 옛 기록은 <b>옛 기록 불러오기</b>로 옮겨요.'],
        ['인쇄·보관', '<b>인쇄 · PDF · 엑셀</b>로 서식 모양대로 뽑아 서명·보관해요. 넣은 원본 서식은 대장 화면이나 설정에서 <b>원본 서식 열기</b>로 다시 볼 수 있어요.'],
      ].map(stepCard).join('')}</div><p class="muted">원본 서식과 기록은 이 PC 안에만 저장돼요. 백업 파일 하나에 대장·원본 서식·기록이 모두 들어가요.</p>` });
      return list;
    }
    list.push({ title: '업무 흐름', html: `<div class="g-steps">${[
      ['등록', 'USB·외장하드를 새로 쓰면 <b>휴대용 매체 등록</b>(제1호), PC에서 떼어 낸 하드는 <b>분리 저장매체 등록</b>(제3호). 관리번호가 자동으로 붙어요.', '생길 때마다'],
      ['점검', '<b>정기 점검</b>(제4호)에서 실제로 본 매체에 체크해요. 수량은 자동으로 세요.', '학기마다'],
      ['반출·입', '밖으로 가져가면 <b>반출·입</b>(제5호)에 적고, 돌아오면 "반입 처리" 한 번.', '그때그때'],
      ['불용·재사용', '버리거나 지워 다시 쓰면 <b>확인서</b>(제7·8호). 저장하면 등록 대장에 자동으로 적혀요.', '그때그때'],
      ['IP·카메라', 'PC·프린터 IP는 <b>정보시스템(IP)</b>, 불법촬영카메라 점검은 <b>불법촬영카메라 점검</b>에 적어요.', '수시·학기마다'],
      ['인쇄·보관', '대장마다 <b>인쇄 · PDF · 엑셀</b>로 서식 모양 그대로 뽑아 서명·보관해요(보존 5년).', '학기 말'],
    ].map(stepCard).join('')}</div>` });
    list.push({ title: '때맞춰 챙길 일', html: `<table class="btable g-cal"><thead><tr><th>언제</th><th>할 일</th><th>프로그램에서</th></tr></thead><tbody>
      <tr><td>학기마다</td><td>저장매체 정기 점검</td><td>홈 "정기 점검" 카드 → 지금 점검하기</td></tr>
      <tr><td>학기마다</td><td>불법촬영카메라 자체 점검(2인 1조)</td><td>홈 "불법촬영카메라 점검" 카드</td></tr>
      <tr><td>12월</td><td>불법촬영카메라 점검 결과 자료집계시스템 제출</td><td>홈 카드에 알림이 떠요</td></tr>
      ${opt.cloud ? '' : '<tr><td>점검·확인 뒤</td><td>점검자·확인자 서명</td><td>대장 목록 → [서명] (처음엔 설정 → 전자서명에서 등록)</td></tr>'}
      <tr><td>학년도 말</td><td>지난 기록 엑셀로 내보내고 정리</td><td>설정 → 기록 정리하기</td></tr>
      <tr><td>가끔</td><td>백업 파일 만들기(PC를 바꿀 때 필요)</td><td>설정 → 백업 파일 만들기</td></tr>
      </tbody></table>` });
    list.push({ title: '다른 선생님에게 맡기기 · 담당자가 바뀔 때', html: `<div class="g-steps">${[
      ['대장 하나 맡기기', '구글 공유판 <b>설정 · 공유 권한</b>에서 대장을 "공유 대장으로 만들기" → 선생님 구글 주소로 "권한 주기" → "링크 복사"해서 카톡으로 보내요.'],
      ['끝나면 회수', '선생님 이름 옆 "회수"를 누르면 그 즉시 못 들어와요. 적은 기록은 남아요.'],
      ['담당자가 바뀌면', '공유판 <b>설정 → 담당자 인계</b>에 새 담당자 구글 주소를 적어요. 새 담당자가 공유판에 들어와 "인계 받기"를 누르면 관리자가 바뀌고, 대장 시트가 새 담당자 드라이브로 옮겨져요.'],
      ['PC 기록은', 'PC 프로그램 기록은 <b>백업 파일</b>로 새 담당자 PC에 옮겨요(설정 → 백업에서 복원).'],
    ].map(stepCard).join('')}</div>` });
    return list;
  }
  function stepCard([t, d, when], i) {
    return `<div class="g-step"><div class="g-step-h"><i class="g-n s">${i + 1}</i><b>${t}</b>${when ? `<span class="g-when">${when}</span>` : ''}</div><p>${d}</p></div>`;
  }

  /** opt: { cloud, isOwner, first } · 닫을 때 { hide: true/false }로 알려 줘요 */
  function open(opt = {}) {
    return new Promise((resolve) => {
      const ps = pages(opt);
      let cur = 0;
      const wrap = document.createElement('div');
      wrap.className = 'modal-wrap guide-wrap';
      wrap.innerHTML = `<div class="modal guide" role="dialog" aria-modal="true" aria-label="정보업무 프로그램 활용 안내">
        <div class="modal-head"><h3>정보업무 프로그램 활용 안내</h3><button class="icon-btn" data-g="close" aria-label="닫기">✕</button></div>
        <div class="g-tabs">${ps.map((p, i) => `<button data-g="tab" data-i="${i}">${i + 1}. ${esc(p.title)}</button>`).join('')}</div>
        <div class="modal-body g-page"></div>
        <div class="modal-foot g-foot">${opt.first ? '<label class="chk"><input type="checkbox" id="gHide"> 다음부터 자동으로 띄우지 않기</label>' : '<span></span>'}
          <span class="g-nav"><button class="btn" data-g="prev">이전</button><button class="btn primary" data-g="next">다음</button></span></div></div>`;
      document.body.appendChild(wrap);
      const show = () => {
        wrap.querySelector('.g-page').innerHTML = ps[cur].html;
        wrap.querySelectorAll('[data-g=tab]').forEach((b, i) => b.classList.toggle('on', i === cur));
        wrap.querySelector('[data-g=prev]').disabled = cur === 0;
        wrap.querySelector('[data-g=next]').textContent = cur === ps.length - 1 ? '시작하기' : '다음';
      };
      const close = () => {
        const hide = !!(wrap.querySelector('#gHide') && wrap.querySelector('#gHide').checked);
        wrap.remove();
        document.removeEventListener('keydown', onKey);
        resolve({ hide });
      };
      const onKey = (e) => { if (e.key === 'Escape') close(); if (e.key === 'ArrowRight' && cur < ps.length - 1) { cur++; show(); } if (e.key === 'ArrowLeft' && cur > 0) { cur--; show(); } };
      document.addEventListener('keydown', onKey);
      wrap.addEventListener('click', (e) => {
        const b = e.target.closest('[data-g]');
        if (!b) { if (e.target === wrap) close(); return; }
        const g = b.dataset.g;
        if (g === 'close') close();
        else if (g === 'tab') { cur = +b.dataset.i; show(); }
        else if (g === 'prev' && cur > 0) { cur--; show(); }
        else if (g === 'next') { if (cur < ps.length - 1) { cur++; show(); } else close(); }
      });
      show();
    });
  }

  window.Guide = { open };
})();
