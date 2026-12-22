const assert = require('node:assert/strict');
const vm = require('node:vm');
const test = require('node:test');
const { runApp, html } = require('./helpers/app-runtime');

const player = (id, extra = {}) => ({id,name:`선수${id}`,gender:'M',tier:3,games:0,lastTime:0,status:'waiting',waitingSince:id*100,...extra});
const court = (id, extra = {}) => ({id,type:'A',active:[],next:[],startTime:null,...extra});
const roster = count => Array.from({length:count},(_,i)=>player(i+1));
function runtime(players=[], courts=[court(1)], saved=null, phone=false) {
    const storage = new Map(saved || [['bm_state_v14',JSON.stringify({current:{players,courts,history:[],members:[]},previous:null})]]);
    const elements = new Map();
    const element = () => ({value:'',innerText:'',innerHTML:'',insertAdjacentHTML(position,markup){this.innerHTML+=markup;},style:{},classList:{toggle(){},add(){},remove(){}},setAttribute(){},addEventListener(){},focus(){},click(){}});
    class Clock extends Date { static now(){return 10000000;} }
    const math = Object.create(Math); math.random=()=>0;
    const context = vm.createContext({console,Blob,URL,Date:Clock,Math:math,navigator:{},
        document:{getElementById(id){if(!elements.has(id)) elements.set(id,element());return elements.get(id);},createElement:element,addEventListener(){}},
        window:{navigator:{},matchMedia:()=>({matches:phone}),addEventListener(){}},
        localStorage:{getItem:key=>storage.get(key)??null,setItem:(key,value)=>storage.set(key,value)},
        setTimeout(){},clearTimeout(){},setInterval(){}});
    runApp(context);
    return {context,storage,elements,run:code=>vm.runInContext(code,context),json:code=>JSON.parse(vm.runInContext(`JSON.stringify(${code})`,context)),set:(id,value)=>{context.document.getElementById(id).value=String(value);}};
}

test('자동 편성은 성공 시에만 팀을 만들고 한 번의 되돌리기로 편성을 취소한다', () => {
    const app = runtime(roster(8), [court(1), court(2)]);
    const before = app.run('serializeState()');
    app.set('stagingMatchType', 'X');
    app.run('matchStagingCourt()');
    assert.equal(app.run('serializeState()'), before);
    assert.match(app.elements.get('stagingCourtList').innerHTML, /편성된 다음 경기가 없습니다/);

    app.set('stagingMatchType', 'M');
    app.run('matchStagingCourt(); matchStagingCourt()');
    assert.deepEqual(app.json('courts.map(c=>courtTitle(c.id))'), ['코트 1','코트 2','대기 코트 1','대기 코트 2']);
    assert.equal(app.run('new Set(courts.map(c => c.id)).size'), 4);
    assert.equal(app.run('courts.slice(2).every(c => c.next.length === 4 && !c.active.length && c.startTime === null)'), true);
    assert.doesNotMatch(html, /대기 코트 추가/);

    const reloaded = runtime([], [], app.storage);
    reloaded.run('undoLastAction(); executeConfirm()');
    assert.equal(reloaded.run('courts.length'), 3);
    assert.equal(reloaded.run('players.filter(p => p.status === "waiting").length'), 4);
});

test('상단 배정 버튼은 선택한 대기 팀을 배정하고 남은 팀으로 선택을 옮긴다', () => {
    const list = roster(8);
    const app = runtime(list, [
        court(1), court(2),
        court(3, {isWaiting:true, next:list.slice(0, 4)}),
        court(4, {isWaiting:true, next:list.slice(4)})
    ]);
    const cards = app.elements.get('stagingCourtList');
    const assign = app.elements.get('stagingAssign');
    assert.equal([...html.matchAll(/id="stagingAssign"/g)].length, 1);
    assert.doesNotMatch(cards.innerHTML, /코트 배정|transfer-next-/);
    assert.match(cards.innerHTML, /id="staging-select-3"[^>]*aria-pressed="true"/);
    assert.equal(assign.disabled, false);
    assert.equal(app.elements.get('stagingSelection').textContent, '대기 코트 1 선택됨');

    app.run('toggleStagingCourtSelection(3)');
    assert.equal(assign.disabled, true);
    assert.equal(app.elements.get('stagingSelection').textContent, '');
    app.run('render(); assignSelectedStagingCourt()');
    assert.equal(assign.disabled, true);
    assert.doesNotMatch(cards.innerHTML, /aria-pressed="true"/);
    assert.equal(app.run('transferSourceCourtId'), null);

    app.run('toggleStagingCourtSelection(4); render(); assignSelectedStagingCourt()');
    assert.match(cards.innerHTML, /id="staging-select-4"[^>]*aria-pressed="true"/);
    assert.equal(app.elements.get('stagingSelection').textContent, '대기 코트 2 선택됨');
    assert.equal(app.elements.get('transferSourceName').innerText, '대기 코트 2');
    assert.match(app.elements.get('transferSourcePlayers').innerHTML, /aria-label="A팀"><span class="transfer-player">선수5<\/span> <span class="transfer-player">선수6<\/span>/);
    app.run('confirmTransferNext()');
    assert.deepEqual(app.json('courts[0].next.map(player => player.id)'), [5, 6, 7, 8]);
    assert.match(cards.innerHTML, /id="staging-select-3"[^>]*aria-pressed="true"/);

    app.run('assignSelectedStagingCourt(); confirmTransferNext()');
    assert.deepEqual(app.json('courts[1].next.map(player => player.id)'), [1, 2, 3, 4]);
    assert.equal(assign.disabled, true);
});

test('대기 코트 정보창은 편성된 선수 조합별 전체·같은 팀·상대 팀 횟수를 표시한다', () => {
    const list = roster(6);
    list[0].name = '<선수1>';
    const app = runtime(list, [court(1), court(2, {isWaiting:true, next:list.slice(0, 4)})]);
    app.context.records = [
        {pIds:[1, 2, 5, 6]},
        {pIds:[1, 5, 2, 6]},
        {pIds:[3, 4, 5, 6]},
        {pIds:[3, 1, 4, 6]},
        {pIds:[2, 4, 5, 6]},
        {pIds:[2, 5, 3, 6]},
        {names:'<선수1>, 선수2, 선수3, 선수4'}
    ];
    app.run('history = records.map(record => ({...record, endTime:Date.now()})); openStagingMatchInfo(2)');
    assert.match(app.elements.get('stagingCourtList').innerHTML, /aria-label="대기 코트 1 경기 이력"/);
    assert.equal(app.elements.get('stagingMatchInfoTitle').innerText, '대기 코트 1 · 경기 이력');
    assert.equal(app.elements.get('stagingMatchInfoModal').style.display, 'flex');
    const body = app.elements.get('stagingMatchInfoBody');
    assert.match(body.innerHTML, /오늘 처음 만나는 조합이에요/);
    const counts = [...body.innerHTML.matchAll(/class="sr-only">([^<]+)<\/span><span aria-hidden="true">(\d+)판<\/span>/g)]
        .map(([, label, total]) => [label, Number(total)]);
    assert.deepEqual(counts, [
        ['&lt;선수1&gt; · 선수2, 전체 2판, 같은 팀 1판, 상대 팀 1판', 2],
        ['&lt;선수1&gt; · 선수3, 전체 1판, 같은 팀 1판, 상대 팀 0판', 1],
        ['선수2 · 선수4, 전체 1판, 같은 팀 1판, 상대 팀 0판', 1],
        ['선수3 · 선수4, 전체 2판, 같은 팀 1판, 상대 팀 1판', 2],
        ['&lt;선수1&gt; · 선수4, 전체 1판, 같은 팀 0판, 상대 팀 1판', 1],
        ['선수2 · 선수3, 전체 1판, 같은 팀 0판, 상대 팀 1판', 1]
    ]);

    app.run('history.push({pIds:[2, 4, 1, 3], endTime:Date.now() - 86400000}); openStagingMatchInfo(2)');
    assert.match(body.innerHTML, /오늘 처음 만나는 조합이에요/);
    app.run('history.push({pIds:[4, 3, 2, 1], endTime:Date.now()}); openStagingMatchInfo(2)');
    assert.match(body.innerHTML, /오늘 이 조합으로 1판 만났어요/);
    app.run('courts[1].next.pop(); openStagingMatchInfo(2)');
    assert.match(body.innerHTML, /<table class="staging-match-info-table"/);
    assert.equal([...body.innerHTML.matchAll(/scope="row"/g)].length, 3);
    app.run('closeStagingMatchInfo()');
    assert.equal(app.elements.get('stagingMatchInfoModal').style.display, 'none');
});

for(const [mode, compose] of [
    ['자동', 'matchStagingCourt()'],
    ['수동', 'openManualMatch(); players.filter(p => p.status === "waiting").forEach(p => toggleManualSelect(p.id)); confirmManualMatch()']
]) {
    test(`첫 대기 팀을 배정한 뒤 ${mode} 편성하면 남은 팀 뒤에 새 팀을 붙인다`, () => {
        const app = runtime(roster(12), [court(1), court(2)]);
        const queue = 'getCourtsInDisplayOrder().filter(c => isWaitingCourt(c) && c.next.length).map(c => c.id)';
        app.run('matchStagingCourt(); matchStagingCourt()');
        const [first, second] = app.json(queue);
        assert.equal(app.run(`setCourtDisplayOrder([2, 1, ${first}, ${second}])`), true);
        const secondPlayers = app.json(`courts.find(c => c.id === ${second}).next.map(p => p.id)`);
        app.run(`openTransferNext(${first})`);
        app.set('transferCourtSelect', 1);
        app.run('confirmTransferNext()');
        assert.deepEqual(app.json(queue), [second]);

        app.run(compose);
        assert.deepEqual(app.json(queue), [second, first]);
        assert.deepEqual(app.json(`courts.find(c => c.id === ${second}).next.map(p => p.id)`), secondPlayers);
        const cards = [...app.elements.get('stagingCourtList').innerHTML.matchAll(/data-court-id="(\d+)"/g)];
        assert.deepEqual(cards.map(([, id]) => Number(id)), [second, first]);
        assert.deepEqual(runtime([], [], app.storage).json(queue), [second, first]);
    });
}

test('코트 표시 순서는 저장·백업·되돌리기를 지원하고 번호와 경기 배정을 보존한다', () => {
    const list = roster(12);
    list.slice(0, 4).forEach(p => p.status = 'playing');
    list.slice(4).forEach(p => p.status = 'reserved');
    const initialCourts = [
        court(1, {active:list.slice(0, 4), next:list.slice(4, 8), startTime:1000}),
        court(2),
        court(3, {isWaiting:true, next:list.slice(8)})
    ];
    const app = runtime(list, initialCourts);
    const before = app.json('JSON.parse(serializeState())');

    assert.equal(app.run('setCourtDisplayOrder([3, 2, 1])'), true);
    app.run('render()');
    const titles = [...app.elements.get('courtGrid').innerHTML.matchAll(/<span class="court-title">([^<]+)<\/span>/g)]
        .map(([, title]) => title);
    assert.deepEqual(titles, ['코트 2', '코트 1']);
    assert.match(app.elements.get('stagingCourtList').innerHTML, /<span class="court-title">대기 코트 1<\/span>/);
    assert.deepEqual(app.json('courts.map(({displayOrder, ...court}) => court)'), before.courts);
    assert.deepEqual(app.json('players'), before.players);
    assert.deepEqual(app.json('history'), before.history);

    const restored = runtime();
    restored.context.backup = app.json('JSON.parse(serializeState())');
    restored.run('importValidatedData(backup)');
    assert.deepEqual(restored.json('getCourtsInDisplayOrder().map(c => c.id)'), [3, 2, 1]);

    const reloaded = runtime([], [], app.storage);
    assert.deepEqual(reloaded.json('getCourtsInDisplayOrder().map(c => c.id)'), [3, 2, 1]);
    reloaded.run('undoLastAction(); executeConfirm()');
    assert.deepEqual(reloaded.json('JSON.parse(serializeState())'), before);
});

test('코트 순서 변경은 잘못된 목록이나 저장 실패 시 기존 순서를 보존한다', () => {
    const app = runtime([], [court(1), court(2), court(3, {isWaiting:true})]);
    const before = app.run('serializeState()');
    assert.equal(app.run('setCourtDisplayOrder([1, 2, 3])'), true);
    assert.equal(app.run('undoState'), null);
    assert.equal(app.run('setCourtDisplayOrder([1, 1, 3])'), false);
    assert.equal(app.run('setCourtDisplayOrder([1, 2, 4])'), false);
    app.context.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
    assert.equal(app.run('setCourtDisplayOrder([3, 1, 2])'), false);
    assert.equal(app.run('serializeState()'), before);

    app.context.localStorage.setItem = (key, value) => app.storage.set(key, value);
    assert.equal(app.run('setCourtDisplayOrder([3, 1, 2])'), true);
    app.run('delCourt(1); executeConfirm(); addCourt()');
    assert.deepEqual(app.json('getCourtsInDisplayOrder().map(c => c.id)'), [3, 2, 10000000]);
});

test('대기 코트의 자동 편성은 대기 선수 우선·경기 중 보충을 유지하고 경기를 시작하지 않는다',()=>{
    const list=roster(7); list.slice(0,4).forEach(p=>p.status='playing'); list[6].status='resting';
    const app=runtime(list,[court(1,{active:list.slice(0,4),startTime:1000}),court(2,{isWaiting:true})]);
    app.run('matchCourt(2)');
    const ids=app.json('courts[1].next.map(p=>p.id)');
    assert.equal(ids.length,4);
    assert.ok(ids.includes(5)&&ids.includes(6)&&!ids.includes(7));
    assert.match(app.elements.get('toast').innerText, /대기 선수 2명 우선 · 부족한 자리는 게임 중 2명으로 편성/);
    assert.equal(app.run('courts[1].active.length===0&&courts[1].startTime===null&&history.length===0'),true);
    assert.equal(app.run('players.slice(0,4).every(p=>p.status==="playing"&&p.games===0)'),true);
    const before=app.run('serializeState()');
    app.run('matchCourt(1); endGame(2); completeGame(2); applyMatch(2, players.slice(0,4), "active")');
    assert.equal(app.run('serializeState()'),before,'중복 예약과 대기 코트 경기 시작을 차단한다');
});

test('대기 코트 수동 편성·선수 교체·취소는 현재 경기와 선수 대기 시각을 보존한다',()=>{
    const list=roster(8); list.slice(0,4).forEach(p=>p.status='playing');
    list[6].gender = 'F';
    const app=runtime(list,[court(1,{active:list.slice(0,4),startTime:1000}),court(2,{isWaiting:true})]);
    app.run('openManualMatch(2); [1,5,6,7].forEach(toggleManualSelect); confirmManualMatch()');
    assert.equal(app.run('courts[1].next.length'),4);
    assert.equal(app.run('players[0].status'), 'playing');
    const view = app.elements.get('stagingCourtList').innerHTML;
    assert.match(view, /class="match-versus" aria-hidden="true">VS</);
    assert.match(view, /class="player-chip match-player-chip next-chip gender-card gender-f staging-player" aria-label="선수7 · 여성 · C조 · 선수 변경"/);
    assert.doesNotMatch(view, />\s*[남여]\s*</);
    assert.match(view, /class="next-playing-badge">게임 중<\/span>\s*<span class="staging-player-identity">/);
    assert.equal([...view.matchAll(/class="p-info">C조</g)].length, 4);
    app.run('openSwap(2,"next",courts[1].next.findIndex(p=>p.id===7))');
    app.run('doSwap(8)');
    assert.equal(app.run('courts[1].next.some(p=>p.id===8)&&players[6].status==="waiting"'),true);
    app.run('cancelNext(2)');
    assert.equal(app.run('courts[1].next.length===0&&courts[0].startTime===1000'),true);
    assert.equal(app.run('players.slice(4).every(p=>p.waitingSince===p.id*100)'),true);
});

test('대기 코트에서 실제 코트로만 배정하고 현재 경기·팀 순서·타이머를 유지한 뒤 종료 시 승계한다',()=>{
    const list=roster(8); list.slice(0,4).forEach(p=>p.status='playing'); list.slice(4).forEach(p=>p.status='reserved');
    const app=runtime(list,[court(1,{active:list.slice(0,4),startTime:1000}),court(2,{isWaiting:true,next:list.slice(4)}),court(3,{isWaiting:true})]);
    app.run('openTransferNext(2)');
    assert.ok(!app.elements.get('transferCourtOptions').innerHTML.includes('transfer-court-3'));
    assert.equal(app.elements.get('transferConfirmButton').innerText,'1번 코트에 배정');
    assert.equal(app.elements.get('transferResult').innerText,'다음 경기');
    app.set('transferCourtSelect',1); app.run('confirmTransferNext()');
    assert.deepEqual(app.json('courts[0].next.map(p=>p.id)'),[5,6,7,8]);
    assert.equal(app.run('courts[1].next.length===0&&courts[0].startTime===1000&&history.length===0'),true);
    app.run('completeGame(1)');
    assert.deepEqual(app.json('courts[0].active.map(p=>p.id)'),[5,6,7,8]);
    assert.equal(app.run('history.length===1&&players.slice(0,4).every(p=>p.games===1)'),true);
});

test('빈 실제 코트에 배정한 경기 중 선수는 원래 경기 종료 전에는 입장하지 않는다',()=>{
    const list=roster(6); list.slice(0,4).forEach(p=>p.status='playing');
    const app=runtime(list,[court(1,{active:list.slice(0,4),startTime:1000}),court(2),court(3,{isWaiting:true})]);
    app.run('matchCourt(3); openTransferNext(3)');
    app.set('transferCourtSelect',2); app.run('confirmTransferNext(); completeGame(2)');
    assert.equal(app.run('courts[1].active.length===0&&courts[1].next.length===4'),true);
    app.run('completeGame(1); completeGame(2)');
    assert.equal(app.run('courts[1].active.length===4&&courts[1].next.length===0'),true);
});

test('코트 배정 선택지의 다른 코트 종료 대기는 대상 코트와 경기 중인 선수에 따라 표시된다', () => {
    const list = roster(6);
    const [first, second, third, fourth, fifth, sixth] = list;
    [first, second, third, fourth].forEach(p => { p.status = 'playing'; });
    [fifth, sixth].forEach(p => { p.status = 'reserved'; });
    const app = runtime(list, [
        court(1, {active:[first, second, third, fourth], startTime:1000}),
        court(2),
        court(3, {isWaiting:true, next:[first,second,fifth,sixth]})
    ]);
    app.run('openTransferNext(3)');
    assert.equal(app.elements.get('transfer-blocked-2').hidden, false);
    assert.equal(app.elements.get('transfer-blocked-1').hidden, true);
    app.set('transferCourtSelect',2);
    app.run('confirmTransferNext()');
    assert.match(app.elements.get('courtGrid').innerHTML, /1번 코트의 선수1·선수2 경기 종료 후 시작/);
    assert.match(app.elements.get('waitList').innerHTML, /1번 코트 경기 중 · 2번 코트 예약/);
    assert.equal(app.run('courts[1].active.length'), 0);
});

test('다음 대기에서 교체된 선수는 대기로 돌아가고 교체를 한 번에 되돌릴 수 있다', () => {
    const list = roster(5);
    list.slice(0,4).forEach(p => { p.status = 'reserved'; });
    const app = runtime(list, [court(1, {next:list.slice(0,4)})]);
    const before = app.run('serializeState()');

    app.run('openSwap(1,"next",0)');
    const swapModal = html.slice(html.indexOf('id="swapModal"'), html.indexOf('<!-- 다음 대기 코트 이동 모달 -->'));
    assert.match(swapModal, /id="swapCloseButton"/);
    assert.doesNotMatch(swapModal, /type="checkbox"/);
    assert.doesNotMatch(swapModal, /class="picker-note"/);
    app.context.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
    app.run('doSwap(5)');
    assert.equal(app.run('serializeState()'), before);
    app.context.localStorage.setItem = (key, value) => app.storage.set(key, value);

    app.run('openSwap(1,"next",0)');
    app.run('doSwap(5)');
    assert.equal(app.run('players[0].status'), 'waiting');
    assert.equal(app.run('getAutoMatchPool().some(p => p.id === 1)'), true);
    assert.equal(app.run('courts[0].next[0].id'), 5);
    app.run('undoLastAction(); executeConfirm()');
    assert.equal(app.run('serializeState()'), before);
});

test('여복 자동 편성 후 경기 중인 남성 네 명을 수동 편성하면 남복으로 배정된다', () => {
    const list = roster(8);
    list.slice(0, 4).forEach(p => { p.gender = 'F'; });
    const playing = list.slice(4);
    playing.forEach(p => { p.status = 'playing'; });
    const app = runtime(list, [court(1, {active:playing, startTime:1000}), court(2)]);
    app.set('stagingMatchType', 'F');
    app.run('matchStagingCourt(); openManualMatch()');
    assert.equal(app.elements.get('manualTitle').innerText, '수동 편성');

    app.run('[5,6,7,8].forEach(toggleManualSelect)');
    assert.equal(app.elements.get('manualTitle').innerText, '수동 편성');
    assert.equal(app.elements.get('manualTypeWarning').hidden, true);
    app.run('confirmManualMatch()');
    assert.deepEqual(app.json('courts.filter(isWaitingCourt).map(court => court.type)'), ['F','M']);
    assert.equal(app.elements.get('stagingMatchType').value, 'F');
    assert.doesNotMatch(app.elements.get('stagingCourtList').innerHTML, /남복|여복|혼복|자율/);

    app.run('openTransferNext(courts.filter(isWaitingCourt)[1].id); confirmTransferNext()');
    assert.equal(app.run("getCourtMatchType(courts[1], 'next')"), 'M');
    assert.doesNotMatch(app.elements.get('courtGrid').innerHTML, /남복|여복|혼복|자율/);
});

test('수동 편성 유형은 선택 인원에 맞춰 여복·혼복·자율로 정해진다', () => {
    for(const [men, type] of [[0,'F'], [2,'X'], [1,'A'], [3,'A']]) {
        const list = roster(4);
        list.slice(men).forEach(p => { p.gender = 'F'; });
        const app = runtime(list, [court(1)]);
        app.set('stagingMatchType', 'M');
        app.run('openManualMatch(); [1,2,3,4].forEach(toggleManualSelect)');
        assert.equal(app.elements.get('manualTitle').innerText, '수동 편성');
        app.run('toggleManualSelect(4)');
        assert.equal(app.elements.get('manualTitle').innerText, '수동 편성');
        assert.equal(app.elements.get('manualConfirmButton').disabled, true);
        app.run('toggleManualSelect(4); confirmManualMatch()');
        assert.equal(app.run('courts.find(isWaitingCourt).type'), type);
    }
});

test('유형이 정해진 코트에 수동 배정하면 구성 차이를 표시한다', () => {
    const app = runtime(roster(4), [court(1, {type:'X'})]);
    app.run('openManualMatch(1); [1,2,3,4].forEach(toggleManualSelect)');
    assert.match(app.elements.get('manualTypeWarning').innerText, /혼복 기준은 남성 2명 · 여성 2명이며, 현재 선택은 남성 4명 · 여성 0명/);
    assert.equal(app.elements.get('manualTypeWarning').hidden, false);
    assert.equal(app.elements.get('manualConfirmButton').innerText, '혼복 유형으로 배정 (4/4)');
    app.run('confirmManualMatch()');
    assert.equal(app.run("getCourtMatchType(courts[0], 'next')"), 'X');
});

test('빈 코트에 기존 예약이 있으면 두 팀의 예약을 맞바꾸고 경기 시작을 기다린다',()=>{
    const list=roster(8);list.forEach(p=>p.status='reserved');
    const app=runtime(list,[court(1,{next:list.slice(0,4)}),court(2,{isWaiting:true,next:list.slice(4)})]);
    app.run('openTransferNext(2)');
    assert.equal(app.elements.get('transferConfirmButton').innerText,'예약 맞바꾸기');
    assert.equal(app.elements.get('transferExchange').hidden,false);
    assert.equal(app.elements.get('transferResult').innerText,'다음 경기');
    assert.equal(app.elements.get('transferSourceName').innerText,'대기 코트 1');
    assert.equal(app.elements.get('transferSwapTo').innerText,'대기 코트 1');
    const previewNames = id => [...app.elements.get(id).innerHTML.matchAll(/class="transfer-player">([^<]+)<\/span>/g)].map(([,name]) => name);
    assert.deepEqual(previewNames('transferSwapPlayers'), ['선수1', '선수2', '선수3', '선수4']);
    assert.deepEqual(previewNames('transferSourcePlayers'), ['선수5', '선수6', '선수7', '선수8']);
    app.run('confirmTransferNext()');
    assert.equal(app.run('courts[0].active.length===0 && courts[0].startTime===null'),true);
    assert.deepEqual(app.json('courts.map(c=>c.next.map(p=>p.id))'),[[5,6,7,8],[1,2,3,4]]);
    const reloaded=runtime([],[],app.storage);
    assert.equal(reloaded.run('courts[1].isWaiting && players.every(p=>p.status==="reserved")'),true);
    reloaded.run('undoLastAction(); executeConfirm()');
    assert.deepEqual(reloaded.json('courts.map(c=>c.next.map(p=>p.id))'),[[1,2,3,4],[5,6,7,8]]);
});

test('대기 코트 추가·배정 저장 실패와 삭제는 원래 선수·코트 상태를 보존한다',()=>{
    const list=roster(4); list.forEach(p=>p.status='reserved');
    const app=runtime(list,[court(1),court(2,{isWaiting:true,next:list})]);
    const before=app.run('serializeState()');
    app.context.localStorage.setItem=()=>{throw new Error('QuotaExceededError');};
    app.run('addCourt()'); assert.equal(app.run('serializeState()'),before);
    app.run('openTransferNext(2); confirmTransferNext()'); assert.equal(app.run('serializeState()'),before);
    app.context.localStorage.setItem=(key,value)=>app.storage.set(key,value);
    app.run('delCourt(2); executeConfirm()');
    assert.equal(app.run('courts.length===1&&players.every(p=>p.status==="waiting")'),true);
});

test('백업은 대기 코트 구분을 유지하고 경기·타이머가 있는 잘못된 대기 코트를 거절한다',()=>{
    const app=runtime();
    const base={players:roster(4),courts:[court(1,{isWaiting:true})],history:[]};
    app.context.backup=base;
    app.run('importValidatedData(backup)');
    assert.equal(app.run('courts[0].isWaiting'),true);
    for(const extra of [{isWaiting:'true'},{active:base.players},{startTime:1000},{displayOrder:-1}]) {
        app.context.backup={...base,courts:[court(1,{isWaiting:true,...extra})]};
        assert.throws(()=>app.run('validateImportData(backup)'));
    }
    assert.equal(runtime([],[],app.storage).run('courts[0].isWaiting'),true);
});

test('대기 코트는 편성·배정만 표시하고 경기 시작·종료·타이머를 제공하지 않는다',()=>{
    const list=roster(4);list.forEach(p=>p.status='reserved');
    const app=runtime(list,[court(1,{isWaiting:true,next:list})]);
    const view=app.elements.get('stagingCourtList').innerHTML;
    assert.ok(view.includes('대기 코트 1')&&view.includes('staging-card-select')&&view.includes('편성 취소'));
    assert.doesNotMatch(view, /\bcourt-delete\b/);
    assert.match(view, /onclick="delCourt\(1\)"[^>]*aria-label="대기 코트 1 편성 취소"[^>]*>.*href="#icon-close"/);
    assert.ok(!view.includes('endGame(')&&!view.includes('id="timer-'));
    assert.ok(app.run('renderRosterSummary(players[0])').includes('대기 코트 1 편성'));
});

test('수동 편성은 취소하거나 저장에 실패하면 빈 코트를 만들지 않고, 성공하면 기존 빈 자리를 재사용한다', () => {
    const app = runtime(roster(8), [court(1), court(2, {isWaiting:true})]);
    const before = app.run('serializeState()');
    app.run('openManualMatch(); [1,2,3].forEach(toggleManualSelect); closeManualModal()');
    assert.equal(app.run('serializeState()'), before);
    assert.match(app.elements.get('stagingCourtList').innerHTML, /편성된 다음 경기가 없습니다/);

    app.context.localStorage.setItem = () => { throw new Error('QuotaExceededError'); };
    app.run('openManualMatch(); [1,2,3,4].forEach(toggleManualSelect); confirmManualMatch()');
    assert.equal(app.run('serializeState()'), before);
    app.context.localStorage.setItem = (key, value) => app.storage.set(key, value);

    app.run('openManualMatch(); [1,2,3,4].forEach(toggleManualSelect); confirmManualMatch(); addCourt()');
    assert.deepEqual(app.json('courts.map(c => courtTitle(c.id))'), ['코트 1', '대기 코트 1', '코트 2']);
    assert.equal(app.run('courts[1].next.length'), 4);
    assert.equal(app.elements.get('stagingAssign').disabled, false);
    assert.match(html, /id="courtAddButton"[^>]*onclick="[^"]*addCourt\(\)[^"]*"/);
    app.run('cancelNext(2)');
    assert.match(app.elements.get('stagingCourtList').innerHTML, /편성된 다음 경기가 없습니다/);
});

test('빈 일반 코트에 배정해도 다음 대기에 머물며 경기 시작 버튼을 눌러야 타이머가 시작된다',()=>{
    const list=roster(4);list.forEach(p=>p.status='reserved');
    const app=runtime(list,[court(1),court(2,{isWaiting:true,next:list})]);
    const before=app.run('serializeState()');
    app.run('openTransferNext(2)');
    assert.equal(app.elements.get('transferResult').innerText,'다음 경기');
    app.run('confirmTransferNext(); confirmTransferNext()');
    assert.deepEqual(app.json('courts[0].next.map(p=>p.id)'),[1,2,3,4]);
    assert.equal(app.run('courts[0].active.length===0 && courts[0].startTime===null && courts[1].next.length===0 && history.length===0'),true);
    assert.equal(app.run('players.every(p=>p.status==="reserved"&&p.games===0)'),true);
    const reloaded=runtime([],[],app.storage);
    assert.equal(reloaded.run('courts[0].next[0]===players[0] && courts[0].startTime===null'),true);
    reloaded.run('undoLastAction(); executeConfirm()');
    assert.equal(reloaded.run('serializeState()'),before);

    app.run('endGame(1)');
    assert.deepEqual(app.json('courts[0].active.map(p=>p.id)'),[1,2,3,4]);
    assert.equal(app.run('courts[0].startTime===10000000 && courts[0].next.length===0 && history.length===0'),true);
});

test('배정 대상을 바꾸면 배정 결과와 버튼 이름이 선택한 코트를 따른다',()=>{
    const list=roster(8);list.slice(0,4).forEach(p=>p.status='playing');list.slice(4).forEach(p=>p.status='reserved');
    const app=runtime(list,[court(1,{active:list.slice(0,4),startTime:1000}),court(2),court(3,{isWaiting:true,next:list.slice(4)})]);
    app.run('openTransferNext(3)');
    assert.equal(app.elements.get('transferResult').innerText,'다음 경기');
    assert.equal(app.elements.get('transfer-state-1').innerText,'예약 없음');
    assert.equal(app.elements.get('transfer-state-2').innerText,'빈 코트');
    assert.equal(app.elements.get('transferConfirmButton').innerText,'2번 코트에 배정');
    assert.equal(app.elements.get('transferSwap').hidden,true);
    app.set('transferCourtSelect',1);app.run('updateTransferNextPreview()');
    assert.equal(app.elements.get('transferResult').innerText,'다음 경기');
    assert.equal(app.elements.get('transferConfirmButton').innerText,'1번 코트에 배정');
});

test('배정 창을 연 뒤 대상이 경기 중으로 바뀌면 현재 경기를 덮어쓰지 않고 대기 입장한다',()=>{
    const list=roster(8);list.slice(4).forEach(p=>p.status='reserved');
    const app=runtime(list,[court(1),court(2,{isWaiting:true,next:list.slice(4)})]);
    app.run('openTransferNext(2); courts[0].active=players.slice(0,4); courts[0].startTime=5000; syncPlayerAssignmentStatuses([1,2,3,4]); saveAction("다른 경기 시작"); confirmTransferNext()');
    assert.deepEqual(app.json('courts[0].active.map(p=>p.id)'),[1,2,3,4]);
    assert.deepEqual(app.json('courts[0].next.map(p=>p.id)'),[5,6,7,8]);
    assert.equal(app.run('courts[0].startTime'),5000);
});

test('대기 코트에서 편성한 혼복 팀은 재접속과 다음 경기 승계 후에도 혼복 팀 변경 규칙을 유지한다', () => {
    const list = roster(8);
    list.slice(0, 4).forEach(p => p.status = 'playing');
    list.slice(4).forEach((p, index) => {
        p.status = 'reserved';
        p.gender = index % 2 === 0 ? 'M' : 'F';
    });
    const app = runtime(list, [court(1, {active:list.slice(0, 4), startTime:1000}), court(2, {isWaiting:true, type:'X', next:list.slice(4)})]);
    app.run('openTransferNext(2); confirmTransferNext()');
    const reloaded = runtime([], [], app.storage);
    reloaded.run('openSwap(1, "next", 0)');
    assert.doesNotMatch(reloaded.elements.get('swapList').innerHTML, /changeCourtTeam\(3, 8\)/);
    reloaded.run('completeGame(1); openSwap(1, "active", 0); changeCourtTeam(3, 8)');
    assert.deepEqual(reloaded.json('courts[0].active.map(p => p.id)'), [5, 6, 7, 8]);
    reloaded.run('openSwap(1, "active", 0); changeCourtTeam(2, 7)');
    assert.deepEqual(reloaded.json('courts[0].active.map(p => p.id)'), [7, 6, 5, 8]);
});

test('휴대폰에서는 예약이 없는 코트에서 선택한 대기 팀을 바로 배정한다', () => {
    const list = roster(12);
    const courts = [
        court(1, {active:list.slice(0, 4), startTime:1000}), court(2),
        court(3, {isWaiting:true, next:list.slice(4, 8)}),
        court(4, {isWaiting:true, next:list.slice(8)})
    ];
    const tablet = runtime(list, courts);
    assert.doesNotMatch(tablet.elements.get('courtGrid').innerHTML, /assignStagingToCourt/);

    const app = runtime(list, courts, null, true);
    const grid = app.elements.get('courtGrid');
    assert.match(grid.innerHTML, /onclick="assignStagingToCourt\(1\)"[^>]*>다음 팀 배정</);
    assert.match(grid.innerHTML, /onclick="assignStagingToCourt\(2\)"[^>]*aria-label="코트 2에 대기 팀 배정"[^>]*>배정</);
    assert.match(grid.innerHTML, /onclick="endGame\(1\)" aria-label="코트 1 경기 종료" >종료</);
    assert.match(app.elements.get('stagingCourtList').innerHTML, /aria-label="대기 코트 1"[\s\S]*?class="court-title">대기 1</);

    app.run('toggleStagingCourtSelection(4); assignStagingToCourt(1)');
    assert.equal(app.elements.get('transferCourtSelect').value, '1');
    app.run('confirmTransferNext()');
    assert.deepEqual(app.json('courts[0].next.map(p => p.id)'), [9, 10, 11, 12]);
    assert.equal(app.run('courts[0].startTime'), 1000);
    assert.doesNotMatch(grid.innerHTML, /assignStagingToCourt\(1\)/);
});

test('휴대폰에서는 경기 종료 안내에서 바로 되돌릴 수 있고 태블릿 안내는 바뀌지 않는다', () => {
    const list = roster(4);
    const courts = [court(1, {active:list, startTime:1000})];
    const tablet = runtime(list, courts);
    tablet.run('completeGame(1)');
    assert.equal(tablet.context.document.getElementById('toast').innerText, '');

    const app = runtime(list, courts, null, true);
    const before = app.run('serializeState()');
    app.run('completeGame(1)');
    assert.equal(app.elements.get('toast').innerText, '1번 코트 경기를 종료했습니다.');
    assert.match(app.elements.get('toast').innerHTML, /class="toast-undo"[^>]*undoLastAction\(\)/);
    app.run('undoLastAction(); executeConfirm()');
    assert.equal(app.run('serializeState()'), before);
});
