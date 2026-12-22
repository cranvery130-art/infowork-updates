// © 2026 양쌤스튜디오 (https://yangssaem.com/) · 만든 곳 표시를 지우지 말아 주세요.
/*
 * 대장 정의 파일
 * ------------------------------------------------------------
 * 새 대장을 추가하려면 아래 LEDGERS 배열에 항목 하나를 더 넣으면 돼요.
 * 화면(목록·입력 폼·도움말), 인쇄, PDF, 엑셀이 이 정의를 읽어서 자동으로 만들어져요.
 *
 *  kind: 'ledger'   한 줄씩 쌓이는 대장 (관리대장, 점검대장, 반출입대장)
 *        'document' 문서 한 장 안에 여러 줄이 들어가는 확인서 (제7호, 제8호)
 *  fields: 입력 칸. type은 text, textarea, date, datetime, number, select, mediaRef, mediaCheck
 *    - options        드롭다운 목록 (allowCustom: true면 직접 입력도 돼요)
 *    - default        'today' | 'now' | 'setting:키' | 'last'(마지막으로 쓴 값) | 고정값
 *    - remember       예전에 쓴 값을 자동완성으로 보여 줘요
 *    - help           입력 칸 옆에 보이는 작성법
 *    - required       꼭 적어야 하는 칸
 *  print.columns: 종이 서식의 칸. value 안의 {키}가 입력값으로 바뀌어요. \n은 줄바꿈.
 *    - group          두 줄 머리글(예: 수량 아래 Ⅱ급·Ⅲ급)
 *    - width          상대 너비
 *  basis: 지침 근거 [조문, 쪽, 쉬운 설명]
 */
(function () {
  const SRC = '「저장매체 보안관리 및 불용처리 지침」(국가정보원, 2026. 12. 1.)';

  const METHODS = ['포맷 또는 삭제', '완전삭제 제품', '디가우징', '물리적 파괴'];
  const METHOD_HELP =
    '자료 등급에 맞게 삭제 기준표(제12조, 6쪽) 이상으로 적어요. ' +
    '공개 자료가 담긴 USB·SSD·하드디스크는 "포맷 또는 삭제", 기밀·민감 자료면 USB·SSD는 "완전삭제 제품", 하드디스크는 "디가우징 또는 완전삭제 제품", 대외비·비밀은 "물리적 파괴"예요.';

  const DELETE_TABLE = {
    title: '불용처리 때 자료 삭제 기준 (제12조 · 6쪽)',
    head: ['저장매체 \\ 자료', '공개 등급', '기밀·민감 등급', '대외비', '비밀'],
    rows: [
      ['자기테이프·플로피디스크', '자체 판단', '물리적 파괴', '물리적 파괴', '물리적 파괴'],
      ['광디스크(CD·DVD 등)', '자체 판단', '물리적 파괴', '물리적 파괴', '물리적 파괴'],
      ['반도체메모리(SSD·USB 등)', '포맷 또는 삭제', '완전삭제 제품', '물리적 파괴', '물리적 파괴'],
      ['하드디스크', '포맷 또는 삭제', '디가우징 또는 완전삭제 제품', '물리적 파괴', '물리적 파괴'],
    ],
    note: '이 기준과 다른 방법으로 지우려면 국가정보원과 미리 협의해야 해요 (제12조②).',
  };

  const LEDGERS = [
    // ------------------------------------------------------------------ 제1호
    {
      id: 'media',
      no: '제1호 서식',
      title: '휴대용 저장매체 관리대장(일반용)',
      menu: '휴대용 매체 등록',
      section: '매체 등록',
      kind: 'ledger',
      registry: true, // 다른 대장에서 고를 수 있는 매체 목록
      orientation: 'landscape',
      rowsPerPage: 15,
      managerLine: true,
      summary: '학교에서 쓰는 USB·외장하드·CD 같은 휴대용 저장매체를 등록하는 대장이에요. 등록한 매체만 쓸 수 있고, 등록하면 관리번호를 정해 라벨(제6호)을 붙여요.',
      basis: [
        ['제5조①②', '2쪽', '휴대용 저장매체는 서식이나 관리시스템에 등록한 뒤에 써요.'],
        ['제6조①③', '3쪽', '등록된 매체만 쓸 수 있어요. 미등록 매체 사용은 주기적으로 점검해요.'],
        ['제7조①', '3쪽', '서식으로 관리하면 사본 1부를 분임사이버보안담당관에게 내요.'],
        ['제8조②', '4쪽', '일반용은 서랍·캐비닛에 보관하고, 관리번호는 "부서명-일반-연번"(예: 정보부-일반-01)으로 해요.'],
        ['제14조①', '6쪽', '불용처리하면 그 사실을 이 대장에 기록해요. 확인서(제7호)를 쓰면 자동으로 채워져요.'],
      ],
      titleKey: 'mgmtNo',
      fields: [
        { key: 'dept', label: '부서', type: 'select', options: 'setting:depts', allowCustom: true, remember: true, required: true,
          help: '관리번호 앞부분이 돼요. 설정에서 부서 목록을 바꿀 수 있어요.' },
        { key: 'mgmtNo', label: '관리번호', type: 'text', required: true, autoNumber: { from: 'dept', pattern: '{dept}-일반-{nn}' },
          help: '"부서명-일반-연번"으로 적어요 (제8조②5, 4쪽). 부서를 고르면 다음 번호가 자동으로 들어가요.' },
        { key: 'serial', label: '시리얼 번호', type: 'text',
          help: '매체 뒷면이나 포장에 적힌 S/N을 적어요. 없으면 비워 둬도 돼요.' },
        { key: 'mediaType', label: '매체 형태', type: 'select', options: ['USB 메모리', '외장형 HDD', '외장형 SSD', 'CD·DVD', 'SD카드'], allowCustom: true, remember: true, required: true },
        { key: 'handler', label: '취급자', type: 'text', remember: true, required: true,
          help: '그 매체를 직접 쓰는 사람이에요 (제3조5, 1쪽). 라벨의 "부" 칸에도 이 이름을 적어요.' },
        { key: 'regDate', label: '매체 등록 일자', type: 'date', default: 'today', required: true },
        { key: 'disposeDate', label: '불용처리 또는 재사용 일자', type: 'date',
          help: '버리거나 지워서 다시 쓰게 된 날이에요. 이 칸이 채워지면 "사용 끝" 매체로 봐요. 확인서(제7호)를 쓰면 자동으로 채워져요.' },
        { key: 'disposeMethod', label: '불용처리 방법', type: 'select', options: METHODS.concat(['재사용']), allowCustom: true,
          help: METHOD_HELP },
        { key: 'note', label: '비고', type: 'textarea', remember: false,
          help: '보관 장소(서랍·캐비닛), 용도 등을 적어 두면 점검할 때 편해요.' },
      ],
      print: {
        columns: [
          { label: '연번', value: '{#}', width: 5 },
          { label: '관리번호\n(시리얼 번호)', value: '{mgmtNo}\n({serial})', width: 20 },
          { label: '매체 형태', value: '{mediaType}', width: 10 },
          { label: '취급자', value: '{handler}', width: 10 },
          { label: '매체 등록 일자', value: '{regDate}', width: 11 },
          { label: '불용처리 또는\n재사용 일자', value: '{disposeDate}', width: 11 },
          { label: '불용처리 방법', value: '{disposeMethod}', width: 13 },
          { label: '비고', value: '{note}', width: 14 },
        ],
      },
      listColumns: ['mgmtNo', 'mediaType', 'handler', 'regDate', 'disposeDate'],
    },

    // ------------------------------------------------------------------ 제3호
    {
      id: 'sep',
      no: '제3호 서식',
      title: '분리 저장매체 관리대장',
      menu: '분리 저장매체 등록',
      section: '매체 등록',
      kind: 'ledger',
      registry: true,
      orientation: 'landscape',
      rowsPerPage: 15,
      managerLine: true,
      summary: 'PC·노트북·서버를 고치거나 바꿀 때 떼어 낸 하드디스크·SSD(분리 저장매체)를 적는 대장이에요. 떼어 낸 것은 정한 장소에 보관해요.',
      basis: [
        ['제3조3', '1쪽', '분리 저장매체 = 정보시스템에서 떼어 내 따로 보관·이동하는 하드디스크·SSD예요.'],
        ['제5조③', '2쪽', '하드디스크·SSD를 떼거나 다시 달면 그 이력을 이 대장(제3호)에 남겨요.'],
        ['제5조④', '2쪽', '떼어 낸 저장매체는 분리 저장매체로 관리하고 지정된 장소에 보관해요.'],
        ['제14조①', '6쪽', '불용처리하면 그 사실을 이 대장에 기록해요. 확인서(제8호)를 쓰면 자동으로 채워져요.'],
      ],
      titleKey: 'serial',
      fields: [
        { key: 'serial', label: '시리얼 번호', type: 'text', required: true,
          help: '하드디스크·SSD 윗면 스티커의 S/N을 적어요. 확인서(제8호)에서 이 번호로 찾아요.' },
        { key: 'mediaType', label: '매체 형태', type: 'select', options: ['HDD', 'SSD', 'NVMe SSD'], allowCustom: true, remember: true, required: true },
        { key: 'handler', label: '취급자', type: 'text', remember: true, required: true },
        { key: 'sepDate', label: '매체 분리 일자', type: 'date', default: 'today', required: true },
        { key: 'source', label: '떼어 낸 장비', type: 'text', remember: true,
          help: '예: 교무실 3번 PC, 2학년 1반 노트북. 인쇄할 때 비고 칸에 함께 나와요.' },
        { key: 'place', label: '보관 장소', type: 'text', remember: true, default: 'last',
          help: '지정된 장소에 보관해요 (제5조④, 2쪽). 인쇄할 때 비고 칸에 함께 나와요.' },
        { key: 'disposeDate', label: '불용처리 또는 재사용 일자', type: 'date',
          help: '이 칸이 채워지면 "사용 끝"으로 봐요. 확인서(제8호)를 쓰면 자동으로 채워져요.' },
        { key: 'disposeMethod', label: '불용처리 방법', type: 'select', options: METHODS.concat(['재사용']), allowCustom: true, help: METHOD_HELP },
        { key: 'note', label: '비고', type: 'textarea' },
      ],
      print: {
        columns: [
          { label: '연번', value: '{#}', width: 5 },
          { label: '시리얼 번호', value: '{serial}', width: 18 },
          { label: '매체 형태', value: '{mediaType}', width: 9 },
          { label: '취급자', value: '{handler}', width: 10 },
          { label: '매체 분리 일자', value: '{sepDate}', width: 11 },
          { label: '불용처리 또는\n재사용 일자', value: '{disposeDate}', width: 11 },
          { label: '불용처리 방법', value: '{disposeMethod}', width: 13 },
          { label: '비고', value: '{source}\n{place}\n{note}', width: 20 },
        ],
      },
      listColumns: ['serial', 'mediaType', 'source', 'sepDate', 'disposeDate'],
    },

    // ------------------------------------------------------------------ 제4호
    {
      id: 'inspect',
      no: '제4호 서식',
      title: '저장매체 점검대장',
      menu: '정기 점검',
      section: '점검',
      kind: 'ledger',
      orientation: 'landscape',
      rowsPerPage: 15,
      managerLine: true,
      inspection: true,
      esign: { slot: 'inspector', label: '정기 점검 · 점검자 서명', nameKey: 'inspector' },
      summary: '휴대용 저장매체와 분리 저장매체의 수량과 보관 상태를 정기적으로 점검하고 적는 대장이에요. 수량은 등록 대장에서 자동으로 세어 넣어요. 아래 목록에서 실제로 확인한 매체에 체크하면, 홈 화면에서 이번 기간에 점검 안 한 매체를 알려 줘요.',
      basis: [
        ['제7조②', '3쪽', '관리자는 휴대용·분리 저장매체의 수량과 보관 상태를 정기적으로 점검하고 제4호 서식에 기록해요.'],
        ['제6조③', '3쪽', '미등록 휴대용 저장매체 사용도 주기적으로 점검해요.'],
        ['제9조', '5쪽', '없어진 매체가 있으면 즉시 관리자 → 분임사이버보안담당관 → 사이버보안담당관에게 보고해요.'],
      ],
      titleKey: 'date',
      fields: [
        { key: 'date', label: '점검일자', type: 'date', default: 'today', required: true },
        { key: 'checked', label: '확인한 매체', type: 'mediaCheck',
          help: '서랍·캐비닛에서 실제로 본 매체에 체크해요. 체크하지 않은 매체는 "이상 유무"를 "유"로 바꾸고 비고에 적어요.' },
        { key: 'cntII', label: '휴대용 수량 · Ⅱ급', type: 'number', default: 0, group: '휴대용 저장매체 수량' },
        { key: 'cntIII', label: '휴대용 수량 · Ⅲ급', type: 'number', default: 0, group: '휴대용 저장매체 수량' },
        { key: 'cntConf', label: '휴대용 수량 · 대외비', type: 'number', default: 0, group: '휴대용 저장매체 수량' },
        { key: 'cntGen', label: '휴대용 수량 · 일반', type: 'number', default: 'count:media', group: '휴대용 저장매체 수량',
          help: '제1호 대장에서 사용 중인 매체 수가 자동으로 들어가요. 실제와 다르면 고쳐요.' },
        { key: 'cntSep', label: '분리 저장매체 수량', type: 'number', default: 'count:sep',
          help: '제3호 대장에서 아직 불용처리하지 않은 분리 저장매체 수가 자동으로 들어가요.' },
        { key: 'abnormal', label: '이상 유무', type: 'select', options: ['무', '유'], default: '무', required: true,
          help: '없어졌거나 라벨이 떨어졌거나 등록 안 된 매체를 찾았으면 "유"로 하고 비고에 적어요.' },
        { key: 'inspector', label: '점검자 성명', type: 'text', default: 'setting:managerName', remember: true, required: true },
        { key: 'note', label: '비고', type: 'textarea' },
      ],
      print: {
        columns: [
          { label: '점검일자', value: '{date}', width: 12 },
          { group: '휴대용 저장매체 수량', label: 'Ⅱ급', value: '{cntII}', width: 7 },
          { group: '휴대용 저장매체 수량', label: 'Ⅲ급', value: '{cntIII}', width: 7 },
          { group: '휴대용 저장매체 수량', label: '대외비', value: '{cntConf}', width: 7 },
          { group: '휴대용 저장매체 수량', label: '일반', value: '{cntGen}', width: 7 },
          { label: '분리 저장매체\n수량', value: '{cntSep}', width: 10 },
          { label: '이상 유무', value: '{abnormal}', width: 8 },
          { group: '점검자', label: '성명', value: '{inspector}', width: 10 },
          { group: '점검자', label: '서명', value: '', width: 10, sign: true },
          { label: '비고', value: '{note}', width: 18 },
        ],
      },
      listColumns: ['date', 'cntGen', 'cntSep', 'abnormal', 'inspector'],
    },

    // ------------------------------------------------------------------ 제5호
    {
      id: 'carry',
      no: '제5호 서식',
      title: '휴대용 저장매체(전산장비 포함) 반출ㆍ입 대장',
      menu: '반출·입',
      section: '반출·입',
      kind: 'ledger',
      orientation: 'landscape',
      rowsPerPage: 15,
      managerLine: true,
      carry: true,
      esign: { slot: 'confirmer', label: '반출·입 확인자 서명', nameKey: 'confirmer' },
      summary: 'USB·외장하드·노트북 같은 저장매체나 전산장비를 학교 밖으로 가져갈 때(반출)와 다시 가져올 때(반입) 적는 대장이에요. 나갈 때 한 줄을 쓰고, 돌아오면 목록에서 "반입 처리"를 누르면 반입 일시가 채워져요. 입력할 때는 반출 일시를 먼저 적고, 인쇄·엑셀은 공식 서식대로 반입 일시가 앞에 나와요.',
      basis: [
        ['제7조③', '3쪽', '관리자는 휴대용 저장매체의 반출·입을 통제하고 제5호 서식에 기록해요.'],
        ['제7조④', '3쪽', '무단 반출이 없도록 감독하고, 위반을 알면 즉시 사이버보안담당관에게 알려요.'],
        ['제16조④', '7쪽', '분리 저장매체를 밖으로 가져갈 때도 같은 반출·입 통제를 따라요.'],
        ['질의응답 1', '20쪽', '인증서용 USB를 집에 가져갈 때는 인증서 외 업무자료가 없는 상태로 반출하고, 반입하면 최신 백신으로 검사해요.'],
      ],
      titleKey: 'equipName',
      fields: [
        { key: 'ref', label: '등록 매체에서 고르기', type: 'mediaRef', registries: ['media', 'sep'],
          fill: { equipName: 'mediaType', mgmtNo: 'mgmtNo', serial: 'serial', handler: 'handler' },
          help: '등록된 매체를 고르면 장비명·관리번호·시리얼·취급자가 채워져요. 노트북처럼 대장에 없는 전산장비는 비워 두고 아래에 직접 적어요.' },
        { key: 'equipName', label: '장비명', type: 'select', options: ['USB 메모리', '외장형 HDD', '외장형 SSD', '노트북', '태블릿', 'HDD', 'SSD'], allowCustom: true, remember: true, required: true },
        { key: 'mgmtNo', label: '관리번호', type: 'text', remember: true },
        { key: 'serial', label: '시리얼 번호', type: 'text' },
        { key: 'handler', label: '취급자', type: 'text', remember: true, required: true },
        { key: 'reason', label: '반출ㆍ입 사유', type: 'text', remember: true, required: true,
          help: '예: 연수 자료 지참, 외부 수리, 원격근무(인증서만 담아 반출).' },
        { key: 'outTime', label: '반출 일시', type: 'datetime', default: 'now' },
        { key: 'inTime', label: '반입 일시', type: 'datetime',
          help: '돌아왔을 때 적어요. 목록의 "반입 처리" 버튼을 누르면 지금 시각이 들어가요. 반입하면 최신 백신으로 검사한 뒤 써요.' },
        { key: 'confirmer', label: '확인자', type: 'text', default: 'last', remember: true,
          help: '반출·입을 확인한 관리자 이름이에요.' },
      ],
      print: {
        columns: [
          { label: '장비명', value: '{equipName}', width: 12 },
          { label: '관리번호\n(시리얼 번호)', value: '{mgmtNo}\n({serial})', width: 20 },
          { label: '취급자', value: '{handler}', width: 10 },
          { label: '반출ㆍ입 사유', value: '{reason}', width: 20 },
          { label: '반입 일시', value: '{inTime}', width: 14 },
          { label: '반출 일시', value: '{outTime}', width: 14 },
          { label: '확인자', value: '{confirmer}', width: 10, sign: true },
        ],
        // 공식 제5호 서식은 '반입 일시'가 먼저지만, 입력할 때는 나가는 순서대로 '반출 일시'를 먼저 적어요(2026-12-22 TJ 요청).
        // 인쇄·엑셀은 위 columns 순서(공식 서식)를 그대로 써요.
        inputOrder: ['장비명', '관리번호\n(시리얼 번호)', '취급자', '반출ㆍ입 사유', '반출 일시', '반입 일시', '확인자'],
      },
      listColumns: ['equipName', 'mgmtNo', 'handler', 'reason', 'outTime', 'inTime'],
    },

    // ------------------------------------------------------------------ 제7호
    {
      id: 'dispose7',
      no: '제7호 서식',
      title: '휴대용 저장매체 불용처리ㆍ재사용 확인서',
      menu: '휴대용 불용·재사용 확인서',
      section: '불용처리',
      kind: 'document',
      orientation: 'portrait',
      rowsPerPage: 10,
      itemNoun: '휴대용 저장매체',
      applyTo: 'media',
      esign: { slot: 'confirmer', label: '확인자(분임사이버보안담당관) 서명', nameKey: 'confName' },
      summary: 'USB·외장하드 같은 휴대용 저장매체를 버리거나(불용처리) 지운 뒤 다시 쓸 때(재사용) 분임사이버보안담당관에게 확인받는 문서예요. 저장하면 제1호 관리대장에 일자와 방법을 자동으로 적어 줘요.',
      basis: [
        ['제11조', '5쪽', '폐기·양여, 보증기간 중 교체, 임대 반납, 외부 수리 때 자료를 지워야 해요.'],
        ['제12조', '6쪽', '자료 등급별 삭제 기준 이상으로 지워요 (아래 표).'],
        ['제13조', '6쪽', '분임사이버보안담당관이 지워졌는지 확인하고, 업체에 맡기면 입회해요.'],
        ['제14조①②', '6쪽', '관리대장에 기록하고, 제7호 서식으로 분임사이버보안담당관 확인을 받아요.'],
        ['질의응답 6', '22쪽', '비밀용 매체는 일반용으로 바꿔 쓸 수 없고, 물리적으로 파기해야 해요.'],
      ],
      deleteTable: DELETE_TABLE,
      docFields: [
        { key: 'confirmDate', label: '확인일자', type: 'date', default: 'today', required: true },
        { key: 'reqPos', label: '요청자 소속ㆍ직책', type: 'text', default: 'last', remember: true, required: true, help: '예: 정보부 교사' },
        { key: 'reqName', label: '요청자 성명', type: 'text', default: 'setting:managerName', remember: true, required: true },
        { key: 'confName', label: '확인자(분임사이버보안담당관) 성명', type: 'text', default: 'setting:subOfficerName', remember: true, required: true },
      ],
      fields: [
        { key: 'kind', label: '구분', type: 'select', options: ['불용처리', '재사용'], default: '불용처리', required: true,
          help: '버리면 "불용처리", 지운 뒤 다른 사람이나 다른 용도로 다시 쓰면 "재사용"이에요.' },
        { key: 'ref', label: '매체 고르기', type: 'mediaRef', registries: ['media'], activeOnly: true,
          fill: { mgmtNo: 'mgmtNo', serial: 'serial', mediaType: 'mediaType' } },
        { key: 'mgmtNo', label: '관리번호', type: 'text', required: true },
        { key: 'serial', label: '시리얼 번호', type: 'text' },
        { key: 'mediaType', label: '매체 형태', type: 'text', required: true },
        { key: 'method', label: '불용처리 방법', type: 'select', options: METHODS, allowCustom: true, required: true, help: METHOD_HELP },
        { key: 'newNo', label: '신규 관리번호(재사용 시)', type: 'text', help: '재사용할 때만 새로 준 번호를 적고, 라벨도 새 번호로 바꿔 붙여요. 저장할 때 새 번호로 제1호 대장에 등록할지 물어봐요.' },
        { key: 'note', label: '비고', type: 'text', help: '예: 고장, 용도 전환' },
      ],
      print: {
        columns: [
          { label: '연번', value: '{#}', width: 6 },
          { label: '구분\n(불용처리/재사용)', value: '{kind}', width: 13 },
          { label: '관리번호\n(시리얼 번호)', value: '{mgmtNo}\n({serial})', width: 22 },
          { label: '매체 형태', value: '{mediaType}', width: 12 },
          { label: '불용처리 방법', value: '{method}', width: 15 },
          { label: '신규 관리번호\n(재사용 시)', value: '{newNo}', width: 16 },
          { label: '비고', value: '{note}', width: 12 },
        ],
      },
      listColumns: ['confirmDate', 'reqName', 'confName', '_items'],
    },

    // ------------------------------------------------------------------ 제8호
    {
      id: 'dispose8',
      no: '제8호 서식',
      title: '분리 저장매체 불용처리ㆍ재사용 확인서',
      menu: '분리 매체 불용·재사용 확인서',
      section: '불용처리',
      kind: 'document',
      orientation: 'portrait',
      rowsPerPage: 10,
      itemNoun: '분리 저장매체',
      applyTo: 'sep',
      esign: { slot: 'confirmer', label: '확인자(분임사이버보안담당관) 서명', nameKey: 'confName' },
      summary: 'PC에서 떼어 낸 하드디스크·SSD를 버리거나 지운 뒤 다른 PC에 다시 달 때 분임사이버보안담당관에게 확인받는 문서예요. 저장하면 제3호 관리대장에 일자와 방법을 자동으로 적어 줘요.',
      basis: [
        ['제10조·제11조', '5쪽', 'PC를 폐기·양여·교체·반납하거나 외부 수리를 보낼 때 자료 삭제는 기관(학교)장 책임이에요.'],
        ['제12조', '6쪽', '자료 등급별 삭제 기준 이상으로 지워요 (아래 표).'],
        ['제13조②', '6쪽', '업체가 지우면 분임사이버보안담당관이 입회해서 확인·감독해요.'],
        ['제14조①②', '6쪽', '관리대장(제3호)에 기록하고, 제8호 서식으로 분임사이버보안담당관 확인을 받아요.'],
        ['제16조①③', '7쪽', 'PC를 밖으로 내보낼 때는 미리 통제를 받고, 학교·부서·사용자 표시를 모두 떼요.'],
      ],
      deleteTable: DELETE_TABLE,
      docFields: [
        { key: 'confirmDate', label: '확인일자', type: 'date', default: 'today', required: true },
        { key: 'reqPos', label: '요청자 소속ㆍ직책', type: 'text', default: 'last', remember: true, required: true, help: '예: 정보부 교사' },
        { key: 'reqName', label: '요청자 성명', type: 'text', default: 'setting:managerName', remember: true, required: true },
        { key: 'confName', label: '확인자(분임사이버보안담당관) 성명', type: 'text', default: 'setting:subOfficerName', remember: true, required: true },
      ],
      fields: [
        { key: 'kind', label: '구분', type: 'select', options: ['불용처리', '재사용'], default: '불용처리', required: true,
          help: '버리면 "불용처리", 지운 뒤 다른 PC에 다시 달면 "재사용"이에요.' },
        { key: 'ref', label: '매체 고르기', type: 'mediaRef', registries: ['sep'], activeOnly: true,
          fill: { serial: 'serial', mediaType: 'mediaType' } },
        { key: 'serial', label: '시리얼 번호', type: 'text', required: true },
        { key: 'mediaType', label: '매체 형태', type: 'text', required: true, help: 'HDD, SSD처럼 적어요.' },
        { key: 'method', label: '불용처리 방법', type: 'select', options: METHODS, allowCustom: true, required: true,
          help: METHOD_HELP + ' 업체 파쇄 확인서가 있으면 함께 보관해요.' },
        { key: 'note', label: '비고', type: 'text', help: '예: 교무실 PC 교체, 과학실 PC에 장착' },
      ],
      print: {
        columns: [
          { label: '연번', value: '{#}', width: 6 },
          { label: '구분\n(불용처리/재사용)', value: '{kind}', width: 14 },
          { label: '시리얼 번호', value: '{serial}', width: 24 },
          { label: '매체 형태', value: '{mediaType}', width: 12 },
          { label: '불용처리 방법', value: '{method}', width: 18 },
          { label: '비고', value: '{note}', width: 20 },
        ],
      },
      listColumns: ['confirmDate', 'reqName', 'confName', '_items'],
    },

    // ------------------------------------------------------------------ 정보시스템(IP 포함) 관리대장
    {
      id: 'infosys',
      no: '정보시스템 관리대장',
      tag: 'IP',
      formNo: false,
      title: '정보시스템(IP 포함) 관리대장',
      subTitle: '※ PC, 노트북, 프린터, 서버, 네트워크 장비 등',
      printNote: '※ 정보시스템 관리대장에 따라 현황을 비공개로 관리',
      menu: '정보시스템(IP) 관리',
      section: '정보시스템',
      kind: 'ledger',
      registry: true,
      esign: { slot: 'admin', label: '정보시스템 관리자 확인 서명' },
      orientation: 'portrait',
      rowsPerPage: 18,
      src: '정보시스템(IP 포함) 관리대장 서식 [작성방법] · 「학교 네트워크 인프라 관리 실무 매뉴얼」(2026. 7.)',
      srcNote: '"서식"은 대장 서식 아래 [작성방법]이고, 쪽 번호는 매뉴얼 아래쪽에 찍힌 쪽 번호예요.',
      summary: '학교의 PC·노트북·프린터·서버·네트워크 장비와 그 IP 주소를 한곳에 적는 대장이에요. 장비를 새로 들이거나 IP를 바꾸면 한 줄을 쓰고, 버리면 "사용 끝 일자"를 적어요. 같은 IP가 이미 있으면 저장할 때 알려 줘요. 현황은 비공개로 관리해요.',
      basis: [
        ['작성방법', '서식', '취급자는 그 장비를 유지관리하거나 직접 쓰는 사람이에요.'],
        ['작성방법', '서식', '관리번호는 "기관(학교)명 + 용도 + 장비 전체 일련번호"로 정해요. 예: ○○중-교원용-01'],
        ['작성방법', '서식', 'IP는 사설 IP주소 부여 규칙에 따라 줘요 (아래 매뉴얼 10쪽).'],
        ['작성방법', '서식', '관리자 확인(인)은 학교장이 지정한 정보시스템 관리자·관리책임자가 확인하고 도장을 찍어요. 인쇄한 뒤 찍어요.'],
        ['작성방법', '서식', '정보시스템 현황은 비공개로 관리해요. 인쇄물·엑셀 파일을 밖에 올리지 않아요.'],
        ['사설 IP 주소 체계', '매뉴얼 10쪽', 'IP는 10.ABC.XXX.ZZZ 모양이에요. AB는 지역, C는 용도(0~1 업무망, 2~5 교육망, 6 네트워크장비, 7 무선망, 8 기타 시설관리), XXX는 학교 번호, ZZZ는 학교가 11~253에서 차례로 줘요(1~10은 네트워크용으로 비워 둬요).'],
        ['학내전산망 용도별 구분', '매뉴얼 9쪽', '업무망은 교무실·행정실 등 업무 PC, 교육망은 컴퓨터실·실습실·도서실 학생용·중고등학교 교실 PC예요.'],
      ],
      sortBy: 'createdAt', // 적은 순서대로 (종이 대장처럼)
      titleKey: 'mgmtNo',
      fields: [
        { key: 'dept', label: '소속', type: 'text', default: 'last', remember: true, required: true,
          help: '장비가 속한 기관(학교)이에요. 예: ○○중' },
        { key: 'handler', label: '취급자 성명', type: 'text', remember: true,
          help: '장비를 유지관리하거나 직접 쓰는 사람이에요 (작성방법). 공용 장비면 관리 담당자를 적어요.' },
        { key: 'kind', label: '종류', type: 'select', options: ['PC', '노트북', '프린터', '복사기', '서버', '네트워크 장비(스위치 등)', '무선 AP', '태블릿', '전자칠판'], allowCustom: true, remember: true, required: true,
          help: '서버·PC 등 장비 종류예요. 목록에 없으면 직접 적어요.' },
        { key: 'mgmtNo', label: '관리번호', type: 'text', remember: true,
          help: '"기관(학교)명 + 용도 + 장비 전체 일련번호"로 적어요 (작성방법). 예: ○○중-교원용-01. 인쇄하면 종류 칸 아래에 함께 나와요.' },
        { key: 'maker', label: '제조사', type: 'text', remember: true },
        { key: 'introDate', label: '도입일자', type: 'date',
          help: '장비를 들여온 날이에요. 모르면 비워 둬요.' },
        { key: 'ip', label: 'IP', type: 'text', placeholder: '10.ABC.XXX.ZZZ',
          help: '10.ABC.XXX.ZZZ 모양으로 적어요 (매뉴얼 10쪽). C(둘째 숫자의 끝자리)는 용도예요: 0~1 업무망, 2~5 교육망, 6 네트워크장비, 7 무선망, 8 기타. ZZZ는 11~253. IP가 없는 장비면 비워 둬요.' },
        { key: 'net', label: '망 구분', type: 'select', options: ['업무망', '교육망', '네트워크장비', '무선망', '기타(시설관리)'],
          help: '비워 두면 저장할 때 IP를 보고 자동으로 채워요 (매뉴얼 9·10쪽).' },
        { key: 'place', label: '설치 장소', type: 'text', remember: true, help: '예: 교무실, 컴퓨터실, 2학년 교실. 목록에서 찾을 때 편해요.' },
        { key: 'disposeDate', label: '사용 끝 일자(불용·반납)', type: 'date',
          help: '장비를 버리거나 반납해서 더 이상 쓰지 않게 된 날이에요. 이 칸이 채워지면 "사용 끝"으로 봐요. 하드디스크를 떼어 냈으면 분리 저장매체(제3호)에도 적어요.' },
        { key: 'note', label: '비고', type: 'textarea' },
      ],
      print: {
        columns: [
          { label: '연번', value: '{#}', width: 6 },
          { label: '소속', value: '{dept}', width: 11 },
          { label: '취급자\n성명', value: '{handler}', width: 11 },
          { label: '종류\n(서버ㆍPC 등)', value: '{kind}\n{mgmtNo}', width: 17 },
          { label: '제조사', value: '{maker}', width: 11 },
          { label: '도입일자', value: '{introDate}', width: 13 },
          { label: 'IP', value: '{ip}', width: 16 },
          { label: '관리자 확인(인)', value: '', width: 15, sign: true },
        ],
      },
      listColumns: ['mgmtNo', 'kind', 'ip', 'net', 'handler', 'place'],
    },

    // ------------------------------------------------------------------ 불법촬영카메라 점검 대장
    {
      id: 'spycam',
      no: '불법촬영카메라 점검 대장',
      tag: '카메라',
      formNo: false,
      title: '불법촬영카메라 점검 대장',
      printTitle: '{school} 불법촬영카메라 점검 대장',
      subTitle: '{school}',
      headLine: '담당자: {setting:spycamManager}',
      menu: '불법촬영카메라 점검',
      section: '안전 점검',
      kind: 'ledger',
      orientation: 'portrait',
      rowsPerPage: 18,
      spycam: true,
      src: '「2026년 불법촬영카메라 점검 체계 운영 계획」(경상남도교육청 민주시민교육과, 2026. 3.) [참고3] 기관별 불법촬영카메라 점검 대장',
      srcNote: '쪽 번호는 운영 계획 목차 기준이에요.',
      summary: '학교 안 화장실·샤워실·탈의실 등에서 불법촬영카메라를 점검하고 적는 대장이에요. 자체 점검과 외부 점검(경찰청·외부 전문 기관·교육지원청)을 모두 적어요. 정기 점검은 학기마다 1번(연 2회) 하는 걸 권해요. 홈 화면에서 이번 학기 점검 여부를 알려 줘요.',
      basis: [
        ['Ⅳ-3 내부 점검', '4~5쪽', '화장실·샤워실·탈의실은 꼭 점검해요. 교실이나 사람이 드문 곳은 학교가 판단해서 점검해요.'],
        ['Ⅳ-3 내부 점검', '4~5쪽', '점검자는 2인 1조(남·여) 이상으로 정하고, 여러 명을 정해 돌아가며 해요(같은 사람이 1년 내내 점검하지 않아요).'],
        ['Ⅳ-3 내부 점검', '4~5쪽', '정기 점검은 연 2회(학기별 1회, 불시) 권장, 수시 점검은 학교 판단, 수학여행 등 외부 숙박 때는 특별 점검을 해요.'],
        ['Ⅳ-3 안심 점검 요구제', '4쪽', '학교 구성원이 원하는 날짜·장소에 점검을 요청하면 수시로 점검하고, 요청한 사람이 같이 갈 수 있어요.'],
        ['Ⅳ-2 외부 불시 점검', '4쪽', '외부 전문 기관이 연 1회 불시 점검을 하고, 학교가 요청하면 학교전담경찰관이 외부 점검을 해요.'],
        ['Ⅳ-4 발견 시 조치', '7쪽', '발견하면 성 사안으로 보고 현장을 그대로 두고, 즉시 교육청(본청·교육지원청)과 경찰서에 신고해요. 경찰이 증거물을 가져갈 때까지 출입을 막고 보안을 지켜요.'],
        ['Ⅳ-4 전 기관 역할', '6쪽', '점검 결과는 12월에 자료집계시스템으로 내요(따로 안내).'],
        ['참고3', '10쪽', '이 대장의 칸 구성(점검 일자, 자체/외부 점검 여부, 점검 담당자, 조치 여부, 비고)이에요.'],
      ],
      titleKey: 'date',
      fields: [
        { key: 'date', label: '점검 일자', type: 'date', default: 'today', required: true },
        { key: 'type', label: '자체점검 / 외부점검 여부', type: 'select',
          options: ['자체 점검', '외부 점검(경남지방경찰청)', '외부 점검(외부 전문 기관)', '외부 점검(교육지원청)'], allowCustom: true, default: '자체 점검', required: true,
          help: '학교가 직접 했으면 "자체 점검", 경찰·외부 전문 기관·교육지원청이 했으면 해당 외부 점검을 골라요 (참고3, 10쪽).' },
        { key: 'checkers', label: '점검 담당자', type: 'text', remember: true, required: true,
          help: '2인 1조(남·여) 이상으로 적어요. 예: 김○○, 이○○. 같은 사람이 1년 내내 하지 않게 돌아가며 정해요 (Ⅳ-3, 4~5쪽).' },
        { key: 'action', label: '조치 여부', type: 'select', options: ['해당 없음', '발견 → 신고·현장보존'], allowCustom: true, default: '해당 없음', required: true,
          help: '아무것도 없으면 "해당 없음". 발견하면 현장을 그대로 두고 즉시 교육청과 경찰서에 신고해요 (Ⅳ-4, 7쪽).' },
        { key: 'kind', label: '점검 구분', type: 'select', options: ['정기 점검', '수시 점검', '안심 점검 요구', '특별 점검(숙박시설)'], default: '정기 점검',
          help: '정기 점검은 학기마다 1번(불시), 수시 점검은 학교 판단, 안심 점검 요구는 구성원 요청, 특별 점검은 수학여행 등 숙박시설이에요. 인쇄하면 비고 칸에 나와요.' },
        { key: 'places', label: '점검 장소', type: 'text', remember: true, default: 'last',
          help: '화장실·샤워실·탈의실은 꼭 넣어요 (Ⅳ-3, 4~5쪽). 예: 본관·별관 화장실 전체, 체육관 탈의실. 인쇄하면 비고 칸에 나와요.' },
        { key: 'note', label: '비고', type: 'textarea', help: '장비(탐지기) 이름, 동행한 사람, 특이사항을 적어요.' },
      ],
      print: {
        columns: [
          { label: '점검 일자', value: '{date}', width: 16 },
          { label: '자체점검 /\n외부점검 여부', value: '{type}', width: 22 },
          { label: '점검 담당자', value: '{checkers}', width: 18 },
          { label: '조치 여부', value: '{action}', width: 16 },
          { label: '비고', value: '{kind}\n{places}\n{note}', width: 28 },
        ],
      },
      listColumns: ['date', 'type', 'kind', 'checkers', 'action'],
    },
  ];

  window.APP_DEF = { SRC, LEDGERS, DELETE_TABLE };
})();
