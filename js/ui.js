// Shared dialogs, roster/court rendering, and responsive navigation.

let headerActionsOpen = false;
let courtDetailId = null;
let confirmTrigger = null;
let toastTimer = null;
const reserveTypeNames = {A:'자율', M:'남복', F:'여복', X:'혼복'};
const compactCourtsQuery = '(max-width: 600px), (max-height: 500px) and (max-width: 950px) and (pointer: coarse)';

function closeHeaderActions(restoreFocus = false) {
    const wasOpen = headerActionsOpen;
    headerActionsOpen = false;
    document.getElementById('headerActionMenu').classList.remove('is-open');
    document.getElementById('headerMenuButton').setAttribute('aria-expanded', 'false');
    if(wasOpen && restoreFocus) document.getElementById('headerMenuButton').focus({preventScroll:true});
}

function toggleHeaderActions() {
    headerActionsOpen = !headerActionsOpen;
    document.getElementById('headerActionMenu').classList.toggle('is-open', headerActionsOpen);
    document.getElementById('headerMenuButton').setAttribute('aria-expanded', String(headerActionsOpen));
}

function handleHeaderActionsOutside(event) {
    if(headerActionsOpen && !event.target.closest?.('.header-actions')) closeHeaderActions();
}

function handleHeaderActionsKey(event) {
    if(event.key === 'Escape' && headerActionsOpen) closeHeaderActions(true);
}

function closeReserveTypeMenu(restoreFocus = false) {
    const menu = document.getElementById('reserve-type-menu');
    if(menu.hidden !== false) return;
    menu.hidden = true;
    const trigger = document.getElementById('reserve-type-trigger');
    trigger.setAttribute('aria-expanded', 'false');
    if(restoreFocus) trigger.focus({preventScroll:true});
}

function toggleReserveTypeMenu() {
    const menu = document.getElementById('reserve-type-menu');
    if(menu.hidden === false) return closeReserveTypeMenu(true);
    menu.hidden = false;
    document.getElementById('reserve-type-trigger').setAttribute('aria-expanded', 'true');
    document.getElementById(`reserve-type-${getStagingMatchType()}`).focus();
}

function selectReserveType(type) {
    if(!Object.hasOwn(reserveTypeNames, type)) return;
    document.getElementById('stagingMatchType').value = type;
    document.getElementById('reserve-type-label').textContent = reserveTypeNames[type];
    document.getElementById('reserve-type-trigger').setAttribute('aria-label', `편성 경기 유형 · ${reserveTypeNames[type]}`);
    Object.keys(reserveTypeNames).forEach(option => {
        document.getElementById(`reserve-type-${option}`).setAttribute('aria-pressed', String(option === type));
    });
    closeReserveTypeMenu(true);
}

function handleReserveTypeKey(event) {
    if(!['ArrowDown','ArrowUp','Home','End'].includes(event.key)) return;
    if(document.getElementById('reserve-type-menu').hidden) {
        if(event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            toggleReserveTypeMenu();
        }
        return;
    }
    event.preventDefault();
    const options = Object.keys(reserveTypeNames);
    const current = options.findIndex(type => document.activeElement?.id === `reserve-type-${type}`);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? 3 : (Math.max(0,current) + (event.key === 'ArrowDown' ? 1 : 3)) % 4;
    document.getElementById(`reserve-type-${options[next]}`).focus();
}

function handleReserveTypeOutside(event) {
    if(!event.target.closest?.('.reserve-split')) closeReserveTypeMenu();
}

function handleReserveTypeEscape(event) {
    if(event.key === 'Escape') closeReserveTypeMenu(true);
}

function setFormChoice(fieldId, value, options) {
    document.getElementById(fieldId).value = String(value);
    options.forEach(option => {
        document.getElementById(`${fieldId}-${option}`).checked = String(option) === String(value);
    });
}

function setMobileView(view) {
    cancelCourtHold();
    closeHeaderActions();
    closeReserveTypeMenu();
    const showWaitingRoom = view === 'waiting';
    const mainContainer = document.getElementById('mainContainer');
    const courtsTab = document.getElementById('mobileCourtsTab');
    const waitingTab = document.getElementById('mobileWaitingTab');

    mainContainer.classList.toggle('mobile-view-courts', !showWaitingRoom);
    mainContainer.classList.toggle('mobile-view-waiting', showWaitingRoom);
    courtsTab.classList.toggle('active', !showWaitingRoom);
    waitingTab.classList.toggle('active', showWaitingRoom);
    courtsTab.setAttribute('aria-selected', String(!showWaitingRoom));
    waitingTab.setAttribute('aria-selected', String(showWaitingRoom));
    courtsTab.setAttribute('tabindex', showWaitingRoom ? '-1' : '0');
    waitingTab.setAttribute('tabindex', showWaitingRoom ? '0' : '-1');
    document.getElementById('courtHeaderActions').hidden = showWaitingRoom;
    document.getElementById('waitingHeaderActions').hidden = !showWaitingRoom;

    if (!showWaitingRoom) {
        if(selectedRosterPlayerId !== null) closeRosterActionSheet();
        fitCourtGrid();
    }

    if (showWaitingRoom && waitingRoomCollapsed) {
        waitingRoomCollapsed = false;
        mainContainer.classList.remove('waiting-collapsed');
        updateWaitingToggleButton();
    }
}

function handleWorkspaceTabKey(event) {
    if(!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const waitingSelected = document.getElementById('mobileWaitingTab').getAttribute('aria-selected') === 'true';
    const showWaiting = event.key === 'End' || (event.key !== 'Home' && !waitingSelected);
    setMobileView(showWaiting ? 'waiting' : 'courts');
    document.getElementById(showWaiting ? 'mobileWaitingTab' : 'mobileCourtsTab').focus({preventScroll:true});
}

function showConfirmModal(msg, callback, {title = '확인', action = '실행'} = {}) {
    confirmTrigger = document.activeElement;
    document.getElementById('confirmTitle').innerText = title;
    document.getElementById('confirmActionButton').innerText = action;
    document.getElementById('confirmMsg').innerText = msg;
    onConfirmAction = callback;
    document.getElementById('confirmModal').style.display = 'flex';
    document.getElementById('confirmCancelButton')?.focus({preventScroll:true});
}

function executeConfirm() {
    if (onConfirmAction) {
        onConfirmAction();
        onConfirmAction = null;
    }
    closeConfirmModal(false);
}

function closeConfirmModal(restoreFocus = true) {
    document.getElementById('confirmModal').style.display = 'none';
    onConfirmAction = null;
    if(restoreFocus && confirmTrigger?.isConnected) confirmTrigger.focus({preventScroll:true});
    confirmTrigger = null;
}

function handleConfirmModalKey(event) {
    if(event.key === 'Escape') {
        event.stopPropagation();
        closeConfirmModal();
    }
    trapDialogTab(event);
}

function updateUndoButton() {
    const button = document.getElementById('undoButton');
    button.disabled = !undoState;
    button.title = undoState ? `${undoLabel} 되돌리기` : '되돌릴 작업이 없습니다.';
    button.setAttribute('aria-label', button.title);
}

function showToast(msg, undoable = false) {
    const t = document.getElementById("toast"); t.innerText = msg;
    if(undoable) t.insertAdjacentHTML('beforeend', '<button type="button" class="toast-undo" onclick="hideToast(); undoLastAction()">되돌리기</button>');
    t.className = document.getElementById('membersModal').style.display === 'flex' ? 'show members-open' : 'show';
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, undoable ? 6000 : 3000);
}

function hideToast() {
    const t = document.getElementById("toast");
    t.className = t.className.replace("show", "");
}

function toggleWaitingRoom() {
    waitingRoomCollapsed = !waitingRoomCollapsed;
    document.getElementById('mainContainer').classList.toggle('waiting-collapsed', waitingRoomCollapsed);
    updateWaitingToggleButton();
    if(waitingRoomCollapsed && selectedRosterPlayerId !== null) closeRosterActionSheet();
}

function setRosterFilter(status) {
    rosterFilter = status;
    selectedRosterPlayerId = null;
    collapsedStatuses.delete(status);
    renderRoster();
    document.getElementById('waitList').scrollTop = 0;
}

function resetRosterFilters() {
    document.getElementById('searchInput').value = '';
    collapsedStatuses.clear();
    setRosterFilter('all');
}

function toggleRosterSearch(forceOpen = null) {
    closeHeaderActions();
    const search = document.getElementById('rosterSearch');
    const button = document.getElementById('waitingSearchToggle');
    const input = document.getElementById('searchInput');
    const shouldOpen = forceOpen === null ? search.hidden : forceOpen;
    search.hidden = !shouldOpen;
    document.getElementById('rosterSearchHeader').hidden = !shouldOpen;
    button.setAttribute('aria-expanded', String(shouldOpen));
    button.title = shouldOpen ? '선수 검색 닫기' : '선수 검색 열기';
    button.setAttribute('aria-label', button.title);
    document.getElementById('waitingSearchIcon').setAttribute('href', shouldOpen ? '#icon-close' : '#icon-search');
    if(shouldOpen) input.focus();
    else {
        input.value = '';
        renderRoster();
        button.focus();
    }
}

function handleRosterSearchKey(event) {
    if(event.key !== 'Escape') return;
    toggleRosterSearch(false);
}

function updateWaitingToggleButton() {
    const button = document.getElementById('waitingToggle');
    if(!button) return;
    button.innerHTML = renderUIIcon(waitingRoomCollapsed ? 'chevron-right' : 'chevron-left');
    button.title = waitingRoomCollapsed ? '대기실 펼치기' : '대기실 접기';
    button.setAttribute('aria-label', button.title);
}

function formatTime(timestamp) {
    const d = new Date(timestamp);
    return `${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}`;
}

function formatElapsedTime(startTime) {
    const diff = Math.max(0, Math.floor((Date.now() - startTime) / 1000));
    const min = Math.floor(diff / 60);
    const sec = diff % 60;
    return `${min.toString().padStart(2,'0')}:${sec.toString().padStart(2,'0')}`;
}

function openSettings() { document.getElementById('settingsModal').style.display='flex'; }

function closeSettings() { document.getElementById('settingsModal').style.display='none'; }

function openInfoModal() { document.getElementById('infoModal').style.display='flex'; }

function closeInfoModal() { document.getElementById('infoModal').style.display='none'; }

function renderRosterActionSheet() {
    const sheet = document.getElementById('rosterActionSheet');
    const player = players.find(candidate => String(candidate.id) === String(selectedRosterPlayerId));
    const waitingCourt = document.getElementById('waitingCourt');

    if(!player) {
        selectedRosterPlayerId = null;
        sheet.innerHTML = '';
        sheet.hidden = true;
        waitingCourt.classList.remove('has-roster-selection');
        document.getElementById('toast').classList.remove('roster-sheet-open');
        return;
    }

    const safePlayerName = escapeHTML(player.name);
    const canToggleRest = player.status === 'waiting' || player.status === 'resting';
    const shuttleActionLabel = player.shuttlecock ? '콕 냄 표시 취소' : '콕 냄 표시';
    sheet.innerHTML = `
        <h2 id="rosterSheetName" class="roster-sheet-name" title="${safePlayerName}">${safePlayerName}</h2>
        <div class="roster-sheet-action-buttons" role="group" aria-label="${safePlayerName} 선수 관리 동작">
            ${canToggleRest ? `<button type="button" class="roster-action ${player.status === 'resting' ? 'resume' : 'rest'}" onclick="toggleRestStatus(${player.id})" title="${player.status === 'resting' ? '대기로 복귀' : '휴식'}">${renderRosterActionIcon(player.status === 'resting' ? 'resume' : 'rest')}<span>${player.status === 'resting' ? '복귀' : '휴식'}</span></button>` : ''}
            <button type="button" class="roster-action shuttle ${player.shuttlecock ? 'active' : ''}" onclick="toggleShuttlecock(${player.id})" aria-pressed="${player.shuttlecock}" aria-label="${shuttleActionLabel}">${renderRosterActionIcon(player.shuttlecock ? 'cancel' : 'shuttle')}<span>${player.shuttlecock ? '콕 취소' : '콕 냄'}</span></button>
            <button type="button" class="roster-action edit" onclick="openPModal(${player.id})" title="정보 수정">${renderRosterActionIcon('edit')}<span>수정</span></button>
            <button type="button" class="roster-action cancel" onclick="closeRosterActionSheet(true)" aria-label="선수 선택 취소">${renderRosterActionIcon('close')}<span>취소</span></button>
        </div>`;
    sheet.hidden = false;
    waitingCourt.classList.add('has-roster-selection');
    document.getElementById('toast').classList.add('roster-sheet-open');
}

function renderRosterSummary(player, timerPrefix = '', status = player.status) {
    const safePlayerName = escapeHTML(player.name);
    const partner = getTournamentPartner(player);
    const statusLabels = {waiting:'대기 중', reserved:'예약됨', playing:'게임 중', resting:'휴식 중'};
    const currentCourt = courts.find(court => court.active.some(p => p.id === player.id));
    const nextCourt = courts.find(court => court.next.some(p => p.id === player.id));
    const locations = [
        currentCourt ? `${courtLabel(currentCourt.id)} 경기 중` : '',
        nextCourt ? `${courtLabel(nextCourt.id)} ${isWaitingCourt(nextCourt) ? '편성' : '예약'}` : ''
    ].filter(Boolean).join(' · ');
    return `<span class="roster-summary">
        <span class="roster-identity">
            <span class="roster-name-line"><span class="p-name" title="${safePlayerName}">${safePlayerName}</span>${partner ? `<span class="roster-partner" title="파트너: ${escapeHTML(partner.name)}">${renderUIIcon('users')}<span>파트너 · ${escapeHTML(partner.name)}</span></span>` : ''}</span>
            <span class="roster-details"><span>${player.gender === 'M' ? '남' : '여'} · ${tiers[player.tier]}</span><span>${player.games}경기</span>${isGuestPlayer(player) ? '<span class="roster-guest-badge">게스트</span>' : ''}${player.shuttlecock ? `<span class="roster-shuttle" role="img" aria-label="콕 냄" title="콕 냄">${renderUIIcon('shuttle')}</span>` : ''}</span>
        </span>
        <span class="roster-metrics">
            ${status === 'waiting' || status === 'reserved' ? `<span id="${timerPrefix}waiting-time-${player.id}" class="roster-wait-time">${formatWaitingTime(player)}</span>` : `<span class="roster-status-label">${statusLabels[status]}</span>`}
            ${locations ? `<span id="${timerPrefix}roster-location-${player.id}" class="roster-location">${locations}</span>` : ''}
        </span>
    </span>`;
}

function renderRoster() {
    const keyword = document.getElementById('searchInput').value.trim().toLowerCase();
    const counts = {all:players.length, waiting:0, reserved:0, playing:0, resting:0};
    players.forEach(p => counts[p.status]++);
    Object.keys(counts).forEach(status => {
        document.getElementById(`rosterCount-${status}`).innerText = counts[status];
        document.getElementById(`rosterFilter-${status}`).setAttribute('aria-pressed', String(rosterFilter === status));
    });

    const renderWaitList = () => {
        const container = document.getElementById('waitList');
        if(!container) return;
        container.innerHTML = '';

        let list = players.filter(p => p.name.toLowerCase().includes(keyword) && (rosterFilter === 'all' || p.status === rosterFilter));
        if(!list.some(p => String(p.id) === String(selectedRosterPlayerId) && !collapsedStatuses.has(p.status))) selectedRosterPlayerId = null;
        if(!list.length) {
            container.innerHTML = players.length
                ? `<div class="empty-state roster-empty"><strong>${keyword ? '검색 결과가 없습니다' : '해당 상태의 선수가 없습니다'}</strong><span>다른 상태를 선택하거나 검색어를 바꿔보세요.</span><button type="button" class="btn btn-outline" onclick="resetRosterFilters()">전체 선수 보기</button></div>`
                : `<div class="empty-state roster-empty"><strong>오늘 함께할 선수를 불러오세요</strong><span>회원 명단에서 참석자를 선택하면<br>이곳에서 대기와 경기 현황을 볼 수 있어요.</span><button type="button" class="btn btn-primary" onclick="openMembersModal()">참석자 선택</button></div>`;
            return;
        }

        list.sort((a,b) => {
            const statusScore = { 'waiting': 0, 'reserved': 1, 'playing': 2, 'resting': 3 };
            if(statusScore[a.status] !== statusScore[b.status]) return statusScore[a.status] - statusScore[b.status];
            if(a.games !== b.games) return a.games - b.games;
            return a.lastTime - b.lastTime;
        });

        const statusLabels = {
            waiting: '대기 중',
            resting: '휴식 중',
            reserved: '예약됨',
            playing: '게임 중'
        };
        const statusCounts = list.reduce((counts, player) => {
            counts[player.status] = (counts[player.status] || 0) + 1;
            return counts;
        }, {});

        let previousStatus = null;
        list.forEach(p => {
            if(p.status !== previousStatus) {
                const isCollapsed = collapsedStatuses.has(p.status);
                const statusLabel = statusLabels[p.status] || p.status;
                container.innerHTML += `<div class="list-section list-section-${p.status}"><span>${statusLabel} (${statusCounts[p.status]}명)</span><button type="button" class="btn-text" onclick="toggleStatusList('${p.status}')" aria-expanded="${!isCollapsed}" aria-label="${statusLabel} 목록 ${isCollapsed ? '펼치기' : '접기'}">${isCollapsed ? '펼치기' : '접기'}</button></div>`;
            }
            previousStatus = p.status;
            if(collapsedStatuses.has(p.status)) return;
            const safePlayerName = escapeHTML(p.name);
            const isSelected = String(selectedRosterPlayerId) === String(p.id);

            container.innerHTML += `
            <div id="roster-player-${p.id}" class="player-chip waiting-chip roster-chip gender-card ${getGenderCardClass(p.gender)} roster-status-${p.status} ${p.shuttlecock ? 'has-shuttlecock' : ''} ${isSelected ? 'action-selected' : ''}" role="button" tabindex="0" aria-expanded="${isSelected}" aria-controls="rosterActionSheet" ${p.status === 'playing' || p.status === 'reserved' ? `aria-describedby="roster-location-${p.id}"` : ''} aria-label="${isSelected ? '선택됨 · ' : ''}${safePlayerName}${isGuestPlayer(p) ? ' · 게스트' : ''} · ${p.gender === 'M' ? '남' : '여'} · ${tiers[p.tier]} · ${p.games}경기 · ${statusLabels[p.status]}${p.shuttlecock ? ' · 콕 냄' : ''} 선수 관리 ${isSelected ? '닫기' : '열기'}" onclick="toggleRosterActionSheet(${p.id})" onkeydown="handleRosterCardKey(event, ${p.id})">
                ${renderRosterSummary(p)}
            </div>`;
        });
    };
    renderWaitList();
    renderRosterActionSheet();
}

function focusStagingPanel() {
    if(courtDetailId !== null) closeCourtDetail(false);
    document.getElementById('stagingTitle').focus({preventScroll:!usesCompactMobileCourts()});
}

function toggleStagingCourtSelection(id) {
    const wasSelected = selectedStagingCourtId === id;
    if(selectedStagingCourtId != null) {
        document.getElementById(`staging-select-${selectedStagingCourtId}`)?.setAttribute('aria-pressed', 'false');
    }
    selectedStagingCourtId = wasSelected ? null : id;
    if(!wasSelected) document.getElementById(`staging-select-${id}`)?.setAttribute('aria-pressed', 'true');
    updateStagingAssignment();
}

function updateStagingAssignment() {
    const hasSelection = selectedStagingCourtId != null;
    document.getElementById('stagingAssign').disabled = !hasSelection;
    document.getElementById('stagingSelection').textContent = hasSelection ? `${courtTitle(selectedStagingCourtId)} 선택됨` : '';
}

function assignSelectedStagingCourt() {
    if(selectedStagingCourtId != null) openTransferNext(selectedStagingCourtId);
}

function hasStagedMatch() {
    return courts.some(court => isWaitingCourt(court) && court.next.length > 0);
}

function assignStagingToCourt(targetId) {
    const staged = getCourtsInDisplayOrder().filter(court => isWaitingCourt(court) && court.next.length);
    const source = staged.find(court => court.id === selectedStagingCourtId) ?? staged[0];
    if(source) openTransferNext(source.id, targetId);
    else focusStagingPanel();
}

function focusStagingAssignment() {
    const assign = document.getElementById('stagingAssign');
    (assign.disabled ? document.getElementById('stagingAutoMatch') : assign).focus({preventScroll:true});
}

function usesCompactMobileCourts() {
    return window.matchMedia(compactCourtsQuery).matches;
}

function fitCourtGrid() {
    const height = document.getElementById('courtBoard').clientHeight;
    if(!height) return;
    const grid = document.getElementById('courtGrid');
    if(grid.firstElementChild?.classList.contains('court-board-empty')) return;
    if(usesCompactMobileCourts()) {
        grid.style.removeProperty('--court-row-height');
        grid.classList.remove('fill-court-rows', 'compact-courts', 'roomy-courts', 'short-courts', 'minimal-courts');
        grid.classList.add('summary-courts');
        return;
    }
    const styles = getComputedStyle(grid);
    const columns = Number(styles.getPropertyValue('--court-columns'));
    const rows = Math.max(1, Math.ceil(grid.childElementCount / columns));
    const gap = parseFloat(styles.rowGap);
    const availableHeight = height - gap * (rows - 1);
    const rowHeight = Math.max(0, Math.floor(availableHeight / rows));
    const columnWidth = (grid.clientWidth - (columns - 1) * parseFloat(styles.columnGap)) / columns;
    const summary = columnWidth < 222 || rowHeight < parseFloat(styles.getPropertyValue('--court-compact-height'));
    grid.style.setProperty('--court-row-height', `${rowHeight}px`);
    grid.classList.toggle('fill-court-rows', rows === 2);
    grid.classList.toggle('compact-courts', rowHeight < parseFloat(styles.getPropertyValue('--court-full-height')));
    grid.classList.toggle('summary-courts', summary);
    grid.classList.toggle('roomy-courts', summary && rowHeight >= 254 && columnWidth >= 180);
    grid.classList.toggle('short-courts', rowHeight < 188);
    grid.classList.toggle('minimal-courts', rowHeight < 125);
}

function render() {
    cancelCourtHold();
    closeReserveTypeMenu();
    if(document.getElementById('membersModal').style.display === 'flex') renderMembers();
    document.getElementById('storageError').innerText = storageError;
    document.getElementById('storageError').hidden = !storageError;
    updateUndoButton();
    const orderedCourts = getCourtsInDisplayOrder();
    const stagingCourts = orderedCourts.filter(court => isWaitingCourt(court) && court.next.length);
    const regularCourts = orderedCourts.filter(court => !isWaitingCourt(court));
    if(!stagingCourts.length) {
        selectedStagingCourtId = undefined;
    } else if(selectedStagingCourtId !== null && !stagingCourts.some(court => court.id === selectedStagingCourtId)) {
        selectedStagingCourtId = stagingCourts[0].id;
    }
    updateStagingAssignment();
    document.getElementById('mobileCourtCount').innerText = regularCourts.length;
    document.getElementById('mobileRosterCount').innerText = players.length;
    renderRoster();

    document.getElementById('stagingCourtList').innerHTML = stagingCourts.length
        ? stagingCourts.map(renderWaitingCourt).join('')
        : '<p class="staging-empty">편성된 다음 경기가 없습니다.</p>';

    document.getElementById('courtGrid').innerHTML = regularCourts.length
        ? regularCourts.map(court => `<div class="court-slot" data-court-id="${court.id}">${renderRegularCourt(court)}</div>`).join('')
        : '<div class="court-board-empty"><p>경기를 진행할 코트를 추가하세요.</p><button type="button" class="btn btn-primary" onclick="addCourt()">일반 코트 추가</button></div>';
    fitCourtGrid();
    if(courtDetailId !== null) renderCourtDetail();
}

function renderRegularCourt(c, detail = false) {
    const title = courtTitle(c.id);
    const prefix = detail ? 'detail-' : '';
    const orderKeys = detail ? '' : renderCourtOrderKeys(c.id);
    const hasActive = c.active.length > 0;
    const hasNext = c.next.length > 0;
    const actionLocked = isCourtActionLocked(c.id);
    const blockers = getCourtStartBlockers(c.next, c.id);
    const stateLabel = hasActive ? '경기 중' : !hasNext ? '비어 있음' : blockers.length ? '다른 코트 종료 대기' : '시작 가능';
    const stateColor = hasActive ? '#2563eb' : blockers.length ? '#d97706' : hasNext ? '#16a34a' : '#94a3b8';
    const waitNote = blockers.length ? escapeHTML(describeCourtStartBlockers(blockers)) : '';
    // Phones cannot show the staging list beside every court, so assign from the court itself.
    const compact = usesCompactMobileCourts();
    const canAssignHere = !hasNext && compact && hasStagedMatch();
    const shortLabel = compact && !detail;

    const activeHTML = hasActive ? renderMatchTeams(c, 'active') : `<div class="empty-state"><span class="empty-state-content">${renderUIIcon('shuttle')}<span>${hasNext ? '예약 선수 입장 대기' : '선수를 배정해 주세요'}</span></span></div>`;

    const nextHTML = hasNext ? renderMatchTeams(c, 'next', 'next-chip') : '';

    let mainBtnHTML = '';
    if (hasActive) {
        const label = `경기 종료${hasNext ? blockers.length ? ' · 다음 경기 대기' : ' · 다음 경기 시작' : ''}`;
        mainBtnHTML = `<button class="btn btn-danger" onclick="endGame(${c.id})" ${shortLabel ? `aria-label="${title} ${label}" ` : ''}${actionLocked ? 'disabled' : ''}>${shortLabel ? '종료' : label}</button>`;
    } else if (hasNext) {
        const label = blockers.length ? '다른 코트 종료 대기' : '경기 시작 · 선수 입장';
        mainBtnHTML = `<button class="btn btn-primary" onclick="endGame(${c.id})" ${shortLabel ? `aria-label="${title} ${label}" ` : ''}${blockers.length || actionLocked ? 'disabled' : ''}>${shortLabel ? '시작' : label}</button>`;
    }

    return `
    <div id="${prefix}court-card-${c.id}" class="court-card" data-court-id="${c.id}">
        ${detail ? '' : renderCourtSummary(c, title, stateLabel, stateColor, waitNote, mainBtnHTML, canAssignHere)}
        <div class="cc-header">
            <div class="court-heading"${orderKeys ? ` id="court-heading-${c.id}" role="group" aria-label="${title}" tabindex="0" ${orderKeys}` : ''}>
                <span class="court-title">${title}</span>
                <span class="court-live-state">${stateLabel} <span class="status-dot" style="background:${stateColor}" aria-hidden="true"></span></span>
                <span id="${prefix}timer-${c.id}" class="timer-badge" style="display:${hasActive && c.startTime ? 'inline-flex' : 'none'}">${hasActive && c.startTime ? formatElapsedTime(c.startTime) : '00:00'}</span>
            </div>
            <div class="cc-actions">
                <button type="button" class="court-dismiss court-delete" onclick="delCourt(${c.id})" aria-label="${title} 삭제" title="코트 삭제" aria-haspopup="dialog" aria-controls="confirmModal">${renderUIIcon('close')}</button>
            </div>
        </div>
        <div class="game-section">
            ${activeHTML}
        </div>
        <div class="next-section"${waitNote ? ` title="${waitNote}"` : ''}>
            ${waitNote ? `<p class="court-wait-note">${waitNote}</p>` : ''}
            <div class="next-heading">
                <span class="section-label">다음 대기${hasNext ? '<span class="status-dot" aria-hidden="true"></span>' : ''}</span>
                ${hasNext ? `<div class="next-actions">
                    <button id="${prefix}transfer-next-${c.id}" type="button" class="next-icon-button" onclick="openTransferNext(${c.id})" aria-label="${title} 코트 변경" title="코트 변경">${renderUIIcon('swap')}</button>
                    <button type="button" class="next-icon-button court-dismiss" onclick="confirmCancelNext(${c.id})" aria-label="${title} 예약 취소" title="예약 취소" aria-haspopup="dialog" aria-controls="confirmModal">${renderUIIcon('close')}</button>
                </div>` : `<button id="${prefix}staging-link-${c.id}" type="button" class="btn-text staging-link" onclick="${canAssignHere ? `assignStagingToCourt(${c.id})` : 'focusStagingPanel()'}" aria-controls="${canAssignHere ? 'transferModal' : 'stagingPanel'}">${canAssignHere ? '대기 팀 배정' : '대기 코트에서 편성'}${renderUIIcon('chevron-right')}</button>`}
            </div>
            ${nextHTML}
        </div>
        ${mainBtnHTML || !detail ? `<div class="btn-group">${mainBtnHTML}</div>` : ''}
    </div>`;
}

function renderCourtSummaryTeams(match) {
    const team = (players, label) => `<span class="court-summary-team">
        <span class="court-summary-team-label">${label}팀</span>
        ${players.map(player => {
            const name = escapeHTML(player.name);
            const gender = player.gender === 'M' ? '남' : '여';
            return `<span class="court-summary-player ${getGenderCardClass(player.gender)}" title="${name} · ${gender}성">
                <span class="court-summary-player-name">${name}</span>
                ${renderGenderAccessibility(player.gender)}
            </span>`;
        }).join('')}
    </span>`;
    return `<span class="court-summary-roster">${team(match.slice(0, 2), 'A')}${match.length > 2 ? `<span class="court-summary-versus" aria-hidden="true">VS</span>${team(match.slice(2), 'B')}` : ''}</span>`;
}

function renderCourtSummary(court, title, stateLabel, stateColor, waitNote, mainBtnHTML, canAssignHere) {
    const assignButton = (classes, label) => `<button type="button" class="${classes}" onclick="assignStagingToCourt(${court.id})" aria-label="${title}에 대기 팀 배정" aria-haspopup="dialog" aria-controls="transferModal">${label}</button>`;
    // Phones list one court per line, so the number alone names it and an empty court shows no button until a team is ready.
    const list = usesCompactMobileCourts();
    const mainAction = mainBtnHTML || (canAssignHere ? assignButton('btn btn-outline', '배정') : list ? ''
        : `<button type="button" class="btn btn-outline" onclick="focusStagingPanel()" aria-label="${title} 대기 코트에서 편성" aria-controls="stagingPanel">대기 코트에서 편성</button>`);
    const running = court.active.length && court.startTime;
    const descriptions = [`summary-state-${court.id}`];
    if(court.active.length) descriptions.push(`summary-active-${court.id}`);
    if(court.next.length) descriptions.push(`summary-next-${court.id}`);
    return `<div class="court-summary">
        <button id="court-summary-${court.id}" type="button" class="court-summary-button"
            aria-label="${title} 상세" aria-describedby="${descriptions.join(' ')}" aria-haspopup="dialog" aria-controls="courtDetailModal"
            onclick="openCourtDetail(${court.id})" ${renderCourtOrderKeys(court.id)}>
            <span class="court-summary-heading">
                <span class="court-summary-title"><strong>${list ? courtNumber(court.id) : title}</strong><span class="status-dot" style="background:${stateColor}" aria-hidden="true"></span></span>
                <span id="summary-state-${court.id}" class="court-summary-state"><span class="court-summary-state-label">${stateLabel}</span><span id="summary-timer-${court.id}" class="timer-badge" style="display:${running ? 'inline-flex' : 'none'}">${running ? formatElapsedTime(court.startTime) : ''}</span></span>
            </span>
            ${court.active.length ? `<span id="summary-active-${court.id}" class="court-summary-players">${renderCourtSummaryTeams(court.active)}</span>` : ''}
            ${court.next.length ? `<span id="summary-next-${court.id}" class="court-summary-players court-summary-next">
                <strong>${list ? '다음' : '다음 대기'}</strong>
                ${waitNote ? `<span class="court-summary-wait-note" title="${waitNote}">${waitNote}</span>` : ''}
                ${renderCourtSummaryTeams(court.next)}</span>` : ''}
        </button>
        ${mainAction ? `<div class="court-summary-controls" role="group" aria-label="${title}">${mainAction}</div>` : ''}
        ${court.active.length && canAssignHere ? assignButton('btn-text court-summary-assign', '다음 팀 배정') : ''}
    </div>`;
}

function openCourtDetail(id) {
    courtDetailId = id;
    if(!renderCourtDetail()) return;
    document.getElementById('courtDetailModal').style.display = 'flex';
    document.getElementById('courtDetailClose').focus();
}

function renderCourtDetail() {
    const court = courts.find(candidate => candidate.id === courtDetailId && !isWaitingCourt(candidate));
    if(!court) {
        closeCourtDetail(false);
        return false;
    }
    document.getElementById('courtDetailBody').innerHTML = renderRegularCourt(court, true);
    return true;
}

function closeCourtDetail(restoreFocus = true) {
    const id = courtDetailId;
    courtDetailId = null;
    document.getElementById('courtDetailModal').style.display = 'none';
    document.getElementById('courtDetailBody').innerHTML = '';
    if(restoreFocus && id !== null) document.getElementById(`court-summary-${id}`)?.focus();
}

function handleCourtDetailKey(event) {
    if(event.key === 'Escape') closeCourtDetail();
    trapDialogTab(event);
}

function trapDialogTab(event, selector = 'button:not(:disabled)') {
    if(event.key !== 'Tab') return;
    const controls = [...event.currentTarget.querySelectorAll(selector)];
    const edge = event.shiftKey ? controls[0] : controls.at(-1);
    if(event.target !== edge) return;
    event.preventDefault();
    (event.shiftKey ? controls.at(-1) : controls[0])?.focus();
}

function getCourtActionControl(id) {
    if(courtDetailId !== null) {
        const control = document.getElementById(`detail-${id}`);
        if(control) return control;
    }
    return document.getElementById(id);
}

function renderWaitingCourt(court) {
    const title = courtTitle(court.id);
    const list = usesCompactMobileCourts();
    return `<div class="court-card staging-court-card" data-court-id="${court.id}">
        <div class="cc-header">
            <button id="staging-select-${court.id}" type="button" class="court-heading staging-card-select" aria-pressed="${court.id === selectedStagingCourtId}" onclick="toggleStagingCourtSelection(${court.id})" ${list ? `aria-label="${title}" ` : ''}${renderCourtOrderKeys(court.id)}>
                <span class="staging-selection-mark" aria-hidden="true"></span><span class="court-title">${list ? `대기 ${courtNumber(court.id)}` : title}</span>
            </button>
            ${court.next.length > 1 ? `<button id="staging-match-info-${court.id}" type="button" class="next-icon-button staging-match-info" onclick="openStagingMatchInfo(${court.id})" aria-label="${title} 경기 이력" title="경기 이력" aria-haspopup="dialog" aria-controls="stagingMatchInfoModal">${renderUIIcon('info')}</button>` : ''}
            <button type="button" class="court-dismiss staging-card-cancel" onclick="delCourt(${court.id})" aria-label="${title} 편성 취소" title="편성 취소" aria-haspopup="dialog" aria-controls="confirmModal">${renderUIIcon('close')}</button>
        </div>
        <div class="game-section">
            ${renderMatchTeams(court, 'next')}
        </div>
    </div>`;
}

function renderMatchTeams(court, area, chipClass = '') {
    const match = court[area];
    if(!Array.isArray(match)) return '';
    const renderPlayer = area === 'next' && isWaitingCourt(court)
        ? index => renderStagingPlayer(court, index)
        : index => renderChip(court, area, index, chipClass);
    if(match.length !== 4) {
        return `<div class="player-grid">${match.map((player, index) => renderPlayer(index)).join('')}</div>`;
    }

    const renderTeamPlayers = indexes => indexes.map(renderPlayer).join('');
    return `<div class="match-teams">
        <div class="match-team team-a" role="group" aria-label="A팀">
            <div class="match-team-players">${renderTeamPlayers([0, 1])}</div>
        </div>
        <span class="match-versus" aria-hidden="true">VS</span>
        <div class="match-team team-b" role="group" aria-label="B팀">
            <div class="match-team-players">${renderTeamPlayers([2, 3])}</div>
        </div>
    </div>`;
}

function renderStagingPlayer(court, index) {
    const player = court.next[index];
    const name = escapeHTML(player.name);
    const tier = tiers[player.tier];
    const isMale = player.gender === 'M';
    const playing = isPlayerInCourtArea(player.id, 'active');
    const label = `${name} · ${isMale ? '남성' : '여성'} · ${tier}${playing ? ' · 게임 중' : ''} · 선수 변경`;
    return `<button type="button" class="player-chip match-player-chip next-chip gender-card ${getGenderCardClass(player.gender)} staging-player" aria-label="${label}" aria-haspopup="dialog" aria-controls="swapModal" onclick="openSwap(${court.id}, 'next', ${index})">
        ${playing ? '<span class="next-playing-badge">게임 중</span>' : ''}
        <span class="staging-player-identity">
            <span class="p-name" title="${name}">${name}</span>
            <span class="p-info">${tier}</span>
        </span>
    </button>`;
}

function renderChip(court, area, idx, cls='') {
    const p = court[area][idx];
    const safePlayerName = escapeHTML(p.name);
    const isPlayingReservation = area === 'next' && isPlayerInCourtArea(p.id, 'active');
    const playingBadge = isPlayingReservation ? '<span class="next-playing-badge">게임 중</span>' : '';
    return `<button type="button" class="player-chip match-player-chip gender-card ${getGenderCardClass(p.gender)} ${cls}" aria-label="${safePlayerName} · ${idx < 2 ? 'A' : 'B'}팀 · 선수 변경" onclick="openSwap(${court.id}, '${area}', ${idx})">
        ${renderGenderAccessibility(p.gender)}
        <div class="match-player-content">
            <span class="p-name" title="${safePlayerName}">${safePlayerName}</span>
            <span class="p-info">${tiers[p.tier]}${playingBadge}</span>
        </div>
    </button>`;
}

function getGenderCardClass(gender) {
    return gender === 'M' ? 'gender-m' : 'gender-f';
}

function renderGenderAccessibility(gender) {
    return `<span class="sr-only">성별: ${gender === 'M' ? '남성' : '여성'}</span>`;
}

function renderRosterActionIcon(action) {
    return renderUIIcon(action, `roster-action-icon roster-action-icon-${action}`);
}

function toggleRosterActionSheet(id) {
    selectedRosterPlayerId = String(selectedRosterPlayerId) === String(id) ? null : id;
    renderRoster();
    document.getElementById(`roster-player-${id}`)?.focus({preventScroll:true});
}

function closeRosterActionSheet(returnFocus = false) {
    const playerId = selectedRosterPlayerId;
    selectedRosterPlayerId = null;
    renderRoster();
    if(returnFocus) document.getElementById(`roster-player-${playerId}`)?.focus({preventScroll:true});
}

function handleRosterActionSheetOutsideClick(event) {
    if(selectedRosterPlayerId === null) return;
    if(event.target?.closest?.('.roster-chip')) return;
    closeRosterActionSheet();
}

function handleRosterCardKey(event, id) {
    if(event.target !== event.currentTarget || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    toggleRosterActionSheet(id);
}

function toggleStatusList(status) {
    if(collapsedStatuses.has(status)) collapsedStatuses.delete(status);
    else collapsedStatuses.add(status);
    renderRoster();
}

function escapeHTML(value) {
    const entities = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
    return String(value ?? '').replace(/[&<>"']/g, character => entities[character]);
}

function renderUIIcon(name, className = '') {
    const classes = ['ui-icon', className].filter(Boolean).join(' ');
    return `<svg class="${classes}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><use href="#icon-${name}"></use></svg>`;
}
