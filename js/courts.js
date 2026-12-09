// Court lifecycle, display order, reservations, transfers, scores, and player swaps.

function isWaitingCourt(court) { return court?.isWaiting === true; }

function getCourtsInDisplayOrder() {
    // Legacy and newly added courts keep their relative order after explicitly ordered courts.
    const unordered = Number.MAX_SAFE_INTEGER;
    return [...courts].sort((a, b) => (a.displayOrder ?? unordered) - (b.displayOrder ?? unordered));
}

function setCourtDisplayOrder(ids) {
    const positions = new Map(ids.map((id, index) => [id, index]));
    if(ids.length !== courts.length || positions.size !== courts.length ||
        courts.some(court => !positions.has(court.id))) return false;
    if(getCourtsInDisplayOrder().every((court, index) => court.id === ids[index])) return true;

    courts.forEach(court => { court.displayOrder = positions.get(court.id); });
    return saveAction('코트 순서 변경');
}

function courtNumber(courtId) {
    const court = courts.find(candidate => candidate.id === courtId);
    return courts.filter(candidate => isWaitingCourt(candidate) === isWaitingCourt(court))
        .findIndex(candidate => candidate.id === courtId) + 1;
}

function courtLabel(courtId) {
    const court = courts.find(candidate => candidate.id === courtId);
    return isWaitingCourt(court) ? `대기 코트 ${courtNumber(courtId)}` : `${courtNumber(courtId)}번 코트`;
}

function courtTitle(courtId) {
    return isWaitingCourt(courts.find(court => court.id === courtId)) ? courtLabel(courtId) : `코트 ${courtNumber(courtId)}`;
}

function delCourt(id) {
    const court = courts.find(candidate => candidate.id === id);
    if(!court) return;
    const waiting = isWaitingCourt(court);
    const title = `${courtLabel(id)} ${waiting ? '편성 취소' : '삭제'}`;
    const message = waiting
        ? `${courtLabel(id)} 편성을 취소하시겠습니까?\n선수들의 다음 경기 배정이 해제됩니다.`
        : `${courtLabel(id)}를 삭제하시겠습니까?\n현재 경기와 다음 대기 배정이 해제됩니다.${court.active.length ? ' 진행 중인 경기는 종료 기록에 남지 않습니다.' : ''}`;
    showConfirmModal(message, () => {
        const current = courts.find(candidate => candidate.id === id);
        if(!current) return;
        const label = courtLabel(id);
        const affectedPlayerIds = [...current.active, ...current.next].map(player => player.id);
        courts = courts.filter(candidate => candidate.id !== id);
        syncPlayerAssignmentStatuses(affectedPlayerIds, 'waiting');
        if(!saveAction(`${label} ${waiting ? '편성 취소' : '삭제'}`)) return;
        render();
        if(waiting) document.getElementById('stagingAutoMatch')?.focus({preventScroll:true});
        showToast(waiting ? '편성을 취소했습니다.' : '코트가 삭제되었습니다.');
    }, {title, action:waiting ? '편성 취소' : '코트 삭제'});
}

function isCourtActionLocked(cId) {
    return Date.now() < (courtActionLocks.get(cId) || 0);
}

function endGame(cId) {
    if(isWaitingCourt(courts.find(court => court.id === cId))) return;
    if(isCourtActionLocked(cId)) return;
    const court = courts.find(candidate => candidate.id === cId);
    if(!court || (court.active.length === 0 && court.next.length === 0)) return;
    const previousState = committedState;
    courtActionLocks.set(cId, Date.now() + 1000);
    completeGame(cId);
    if(committedState === previousState) {
        courtActionLocks.delete(cId);
        render();
        return;
    }
    setTimeout(() => {
        if(!isCourtActionLocked(cId)) {
            courtActionLocks.delete(cId);
            render();
        }
    }, 1000);
}

function closeScoreModal() {
    document.getElementById('scoreModal').style.display = 'none';
    pendingHistoryIndex = null;
}

function saveHistoryScore() {
    if(pendingHistoryIndex === null || !history[pendingHistoryIndex]) return;
    const team1Value = document.getElementById('scoreTeam1').value.trim();
    const team2Value = document.getElementById('scoreTeam2').value.trim();
    const validScore = /^\d{1,2}$/;

    if(!validScore.test(team1Value) || !validScore.test(team2Value)) {
        document.getElementById('scoreError').innerText = '두 팀 점수를 0~99 사이의 정수로 입력하세요.';
        return;
    }

    const scores = [Number(team1Value), Number(team2Value)];
    if(scores[0] === scores[1]) {
        document.getElementById('scoreError').innerText = '승패를 기록하려면 서로 다른 점수를 입력하세요.';
        return;
    }

    const historyIndex = pendingHistoryIndex;
    history[historyIndex].scores = [...scores];
    closeScoreModal();
    if(!saveAction('경기 점수 수정')) return;
    openHistory();
    showToast('경기 점수가 저장되었습니다.');
}

function completeGame(cId) {
    const court = courts.find(c => c.id === cId);
    if(!court || isWaitingCourt(court)) return;
    const now = Date.now();
    const hadActiveGame = court.active.length > 0;
    const successionBlockers = getCourtStartBlockers(court.next, cId);
    const affectedPlayerIds = [...court.active, ...court.next].map(p => p.id);

    if(court.active.length > 0) {
        const activePlayers = [...court.active];
        const pIds = activePlayers.map(p => p.id);
        const pNames = activePlayers.map(p => p.name).join(', ');
        const sTime = court.startTime || (now - 10*60*1000);

        const record = {
            startTime: sTime,
            endTime: now,
            cId: cId,
            pIds: pIds,
            names: pNames,
            teamNames: [
                activePlayers.slice(0, 2).map(p => p.name),
                activePlayers.slice(2, 4).map(p => p.name)
            ]
        };
        history.unshift(record);
        if(history.length > 200) history.pop();

        activePlayers.forEach(p => {
            const target = players.find(x => x.id === p.id);
            if(target) { target.games++; target.lastTime = now; }
        });
    }

    if(court.next.length > 0 && successionBlockers.length === 0) {
        setCourtMatch(court, 'active', court.next, getCourtMatchType(court, 'next'));
        setCourtMatch(court, 'next', []);
        court.startTime = Date.now();
    } else {
        setCourtMatch(court, 'active', []);
        court.startTime = null;
    }
    syncPlayerAssignmentStatuses(affectedPlayerIds, 'waiting');
    if(!saveAction(`${courtLabel(cId)} ${hadActiveGame ? '경기 종료' : '경기 시작'}`)) return;
    render();

    if(successionBlockers.length > 0) {
        const prefix = hadActiveGame ? '게임 종료 · 승계 불가' : '게임 시작 불가';
        showToast(`${prefix} · ${describeCourtStartBlockers(successionBlockers)}`);
    }
}

function confirmCancelNext(cId) {
    const court = courts.find(candidate => candidate.id === cId);
    if(!court?.next.length) return;
    const label = courtLabel(cId);
    showConfirmModal(`${label}의 다음 경기 예약을 취소하시겠습니까?\n다음 팀의 예약만 해제됩니다.`, () => cancelNext(cId),
        {title:`${label} 다음 예약 취소`, action:'예약 취소'});
}

function cancelNext(cId) {
    const court = courts.find(c => c.id === cId);
    if(!court?.next.length) return;
    const affectedPlayerIds = court.next.map(p => p.id);
    setCourtMatch(court, 'next', []);
    syncPlayerAssignmentStatuses(affectedPlayerIds, 'waiting');
    if(!saveAction(`${courtLabel(cId)} 다음 예약 취소`)) return;
    render();
    getCourtActionControl(isWaitingCourt(court) ? 'stagingAutoMatch' : `staging-link-${cId}`)?.focus({preventScroll:true});
    showToast(isWaitingCourt(court) ? '편성을 취소했습니다.' : '예약을 취소했습니다.');
}

function getCourtMatchType(court, area) {
    return court[`${area}Type`] ?? court.type;
}

function setCourtMatch(court, area, match, type = court.type) {
    court[area] = match;
    if(match.length && type !== court.type) court[`${area}Type`] = type;
    else delete court[`${area}Type`];
}

function renderTransferPlayers(match) {
    const renderCards = players => players.map(player => `<span class="transfer-player">${escapeHTML(player.name)}</span>`).join(' ');
    if(match.length !== 4) return `<span class="transfer-team">${renderCards(match)}</span>`;
    const renderTeam = (team, label) => `<span class="transfer-team" role="group" aria-label="${label}">${renderCards(team)}</span>`;
    return `${renderTeam(match.slice(0, 2), 'A팀')}<span class="transfer-versus" aria-hidden="true">VS</span>${renderTeam(match.slice(2), 'B팀')}`;
}

function openTransferNext(cId) {
    const source = courts.find(c => c.id === cId);
    if(!source || source.next.length === 0) return showToast("이동할 다음 대기 선수가 없습니다.");
    const targets = getTransferTargets(source);
    if(targets.length === 0) return showToast("변경할 다른 코트가 없습니다.");
    const fromStaging = isWaitingCourt(source);
    const defaultTarget = fromStaging
        ? targets.find(court => !court.active.length && !court.next.length) ?? targets.find(court => !court.next.length) ?? targets[0]
        : targets[0];
    transferSourceCourtId = cId;
    document.getElementById('transferTitle').innerText = fromStaging ? '코트 배정' : '코트 변경';
    document.getElementById('transferDestinationLabel').innerText = fromStaging ? '배정할 코트' : '변경할 코트';
    document.getElementById('transferSourcePlayers').innerHTML = renderTransferPlayers(source.next);
    document.getElementById('transferCourtSelect').value = String(defaultTarget.id);
    document.getElementById('transferCourtOptions').innerHTML = targets.map(court => `<label class="transfer-court-option">
        <input type="radio" name="transferCourt" id="transfer-court-${court.id}" value="${court.id}" onchange="document.getElementById('transferCourtSelect').value=this.value; updateTransferNextPreview()">
        <strong>${courtLabel(court.id)}</strong>
        <span id="transfer-state-${court.id}" class="transfer-note"></span>
        <span id="transfer-blocked-${court.id}" class="transfer-blocked" hidden>다른 코트 종료 대기</span>
    </label>`).join('');
    updateTransferNextPreview();
    document.getElementById('transferModal').style.display = 'flex';
    document.getElementById(`transfer-court-${defaultTarget.id}`)?.focus();
}

function getTransferTargets(source) {
    const targets = getCourtsInDisplayOrder().filter(court => court.id !== source.id);
    const regularTargets = targets.filter(court => !isWaitingCourt(court));
    return isWaitingCourt(source) ? regularTargets : [...regularTargets, ...targets.filter(isWaitingCourt)];
}

function updateTransferNextPreview() {
    const source = courts.find(c => c.id === transferSourceCourtId);
    if(!source) return closeTransferModal();
    const targets = getTransferTargets(source);
    const targetId = Number(document.getElementById('transferCourtSelect').value);
    const target = targets.find(court => court.id === targetId);
    if(!target) return closeTransferModal();

    const fromStaging = isWaitingCourt(source);
    for(const court of targets) {
        const radio = document.getElementById(`transfer-court-${court.id}`);
        if(!radio) continue;
        radio.checked = court.id === target.id;
        document.getElementById(`transfer-state-${court.id}`).innerText = court.next.length ? '예약 있음'
            : court.active.length ? '예약 없음' : '빈 코트';
        document.getElementById(`transfer-blocked-${court.id}`).hidden = isWaitingCourt(court) || !getCourtStartBlockers(source.next, court.id).length;
    }

    const destination = courtLabel(target.id);
    const toStaging = isWaitingCourt(target);
    const sourceLocation = `${courtLabel(source.id)}${fromStaging ? '' : ' · 다음 대기'}`;
    document.getElementById('transferSourceName').innerText = sourceLocation;
    document.getElementById('transferResult').innerText = toStaging ? `${destination} · 편성` : '다음 대기';
    const startNote = document.getElementById('transferStartNote');
    const blockers = toStaging ? [] : getCourtStartBlockers(source.next, target.id);
    startNote.hidden = toStaging;
    startNote.classList.toggle('is-blocked', blockers.length > 0);
    startNote.innerText = blockers.length
        ? `${target.active.length ? '이 코트의 현재 경기와 ' : ''}${describeCourtStartBlockers(blockers)}`
        : target.active.length ? '이 코트의 현재 경기 종료 후 시작 가능' : '배정 후 시작 가능';
    document.getElementById('transferSwap').hidden = !target.next.length;
    if(target.next.length) {
        document.getElementById('transferSwapFrom').innerText = toStaging ? `${destination} · 기존 편성` : '기존 대기';
        document.getElementById('transferSwapTo').innerText = sourceLocation;
        document.getElementById('transferSwapPlayers').innerHTML = renderTransferPlayers(target.next);
    }
    document.getElementById('transferConfirmButton').innerText = fromStaging || toStaging
        ? `${destination}에 배정`
        : `${destination}로 변경`;
}

function closeTransferModal() {
    document.getElementById('transferModal').style.display = 'none';
    const sourceId = transferSourceCourtId;
    transferSourceCourtId = null;
    if(sourceId === null) return;
    if(isWaitingCourt(courts.find(court => court.id === sourceId))) focusStagingAssignment();
    else getCourtActionControl(`transfer-next-${sourceId}`)?.focus({preventScroll:true});
}

function confirmTransferNext() {
    const source = courts.find(c => c.id === transferSourceCourtId);
    const target = courts.find(c => c.id === Number(document.getElementById('transferCourtSelect').value));
    if(!source || !target || !getTransferTargets(source).some(c => c.id === target.id) || source.next.length === 0) return closeTransferModal();
    const swap = target.next.length > 0;
    const fromStaging = isWaitingCourt(source);
    const incoming = source.next;
    const incomingType = getCourtMatchType(source, 'next');
    setCourtMatch(source, 'next', target.next, getCourtMatchType(target, 'next'));
    setCourtMatch(target, 'next', incoming, incomingType);
    const action = fromStaging
        ? `${courtLabel(source.id)} → ${courtLabel(target.id)} 다음 대기 배정${swap ? ' · 예약 맞바꾸기' : ''}`
        : `${courtLabel(source.id)} ${swap ? '↔' : '→'} ${courtLabel(target.id)} 예약 코트 변경`;
    if(!saveAction(action)) return;
    render(); closeTransferModal();
    if(!fromStaging && !source.next.length) {
        getCourtActionControl(`staging-link-${source.id}`)?.focus({preventScroll:true});
    }
    if(fromStaging) {
        showToast(`${courtLabel(target.id)}의 다음 대기에 배정했습니다.${swap ? ' 기존 예약은 대기 코트로 이동했습니다.' : ''}`);
    } else {
        showToast(swap ? `${courtLabel(source.id)}와 ${courtLabel(target.id)}의 예약 코트를 변경했습니다.`
                       : `${courtLabel(target.id)}로 다음 대기를 이동했습니다.`);
    }
}

function isPlayerInCourtArea(playerId, area) {
    return courts.some(court => court[area].some(player => player.id === playerId));
}

function getCourtStartBlockers(lineup, targetCourtId) {
    return courts.flatMap(court => {
        if(court.id === targetCourtId || !court.active.length) return [];
        const names = lineup.filter(player => court.active.some(active => active.id === player.id)).map(player => player.name);
        return names.length ? [{courtId:court.id, names}] : [];
    });
}

function describeCourtStartBlockers(blockers) {
    return blockers.map(({courtId, names}) => `${courtLabel(courtId)}의 ${names.join('·')}`).join(', ') + ' 경기 종료 후 시작';
}

function syncPlayerAssignmentStatus(playerId, fallbackStatus = null) {
    const player = players.find(candidate => candidate.id === playerId);
    if(!player) return;

    if(isPlayerInCourtArea(playerId, 'active')) setPlayerStatus(player, 'playing');
    else if(isPlayerInCourtArea(playerId, 'next')) setPlayerStatus(player, 'reserved');
    else if(fallbackStatus) setPlayerStatus(player, fallbackStatus);
    else if(player.status === 'playing' || player.status === 'reserved') setPlayerStatus(player, 'waiting');
}

function syncPlayerAssignmentStatuses(playerIds, fallbackStatus = null) {
    [...new Set(playerIds)].forEach(playerId => syncPlayerAssignmentStatus(playerId, fallbackStatus));
}

function createCourt(type = 'A', isWaiting = false) {
    const id = Math.max(Date.now(), ...courts.map(court => court.id + 1));
    return {id, type, isWaiting, active:[], next:[], startTime:null};
}

function addCourt() {
    const court = createCourt();
    courts.push(court);
    if(!saveAction(`${courtLabel(court.id)} 추가`)) return;
    render();
}

function openSwap(cId, area, idx) {
    const court = courts.find(candidate => candidate.id === cId);
    if(!court || !court[area] || !court[area][idx]) return;

    swapTarget = {cId, area, idx, playerId:court[area][idx].id};
    document.getElementById('swapRestPlayer').checked = false;
    renderSwapList();
    if(isWaitingCourt(court)) {
        document.getElementById('swapCloseButton').focus({preventScroll:true});
    }
}

function renderSwapList() {
    if(!swapTarget) return;
    const list = document.getElementById('swapList'); list.innerHTML='';
    const court = courts.find(candidate => candidate.id === swapTarget.cId);
    const match = court && court[swapTarget.area];
    if(!match || !match[swapTarget.idx] || match[swapTarget.idx].id !== swapTarget.playerId) return closeSwapModal();
    const selected = match[swapTarget.idx];
    const allowPlayingPlayers = swapTarget.area === 'next';
    document.getElementById('swapRestField').hidden = !allowPlayingPlayers || isPlayerInCourtArea(selected.id, 'active');
    document.getElementById('swapRestLabel').innerText = `교체 후 ${selected.name} 선수 휴식`;
    const details = isWaitingCourt(court)
        ? `${selected.gender === 'M' ? '남성' : '여성'} · ${tiers[selected.tier]} · ${courtLabel(court.id)}`
        : `${courtLabel(court.id)} ${allowPlayingPlayers ? '다음 대기' : '현재 경기'}`;
    document.getElementById('swapHelp').innerText = `${selected.name} · ${details}`;
    if(match.length === 4) {
        list.innerHTML = '<h4 class="picker-section-label">팀 변경 · 상대 팀 선수와 자리 바꾸기</h4>';
        match.forEach((player, index) => {
            if(Math.floor(index / 2) === Math.floor(swapTarget.idx / 2)) return;
            if(getCourtMatchType(court, swapTarget.area) === 'X' && player.gender !== selected.gender) return;
            const status = isPlayerInCourtArea(player.id, 'active') ? 'playing' : player.status;
            list.innerHTML += `<button type="button" class="player-chip waiting-chip roster-chip manual-chip swap-chip gender-card ${getGenderCardClass(player.gender)} roster-status-${status} team-change-choice" onclick="changeCourtTeam(${index}, ${player.id})" aria-label="${escapeHTML(selected.name)}와 ${escapeHTML(player.name)} 자리 바꾸기">
                ${renderRosterSummary(player, 'swap-', status)}
            </button>`;
        });
    }
    list.innerHTML += `<h4 class="picker-section-label">선수 교체</h4><p class="picker-section-description">${allowPlayingPlayers ? '대기 중인 선수와 현재 게임 중인 선수를 선택할 수 있습니다.' : '대기 중인 선수를 선택할 수 있습니다.'}</p>`;

    const candidates = players.filter(player => {
        const isPlaying = isPlayerInCourtArea(player.id, 'active');
        const isAlreadyReserved = isPlayerInCourtArea(player.id, 'next');
        if(isAlreadyReserved) return false;
        if(isPlaying) return allowPlayingPlayers;
        return player.status === 'waiting';
    }).sort((a, b) => {
        const playingOrder = Number(isPlayerInCourtArea(a.id, 'active')) - Number(isPlayerInCourtArea(b.id, 'active'));
        return playingOrder || a.games - b.games || a.lastTime - b.lastTime;
    });

    if(candidates.length === 0) {
        list.innerHTML += '<div class="empty-state" style="padding:24px 12px;">교체 가능한 선수가 없습니다.</div>';
    }

    candidates.forEach(p => {
        const status = isPlayerInCourtArea(p.id, 'active') ? 'playing' : p.status;
        list.innerHTML += `<button type="button" class="player-chip waiting-chip roster-chip manual-chip swap-chip gender-card ${getGenderCardClass(p.gender)} roster-status-${status}" onclick="doSwap(${p.id})">
            ${renderRosterSummary(p, 'swap-', status)}
        </button>`;
    });
    document.getElementById('swapModal').style.display='flex';
}

function changeCourtTeam(otherIndex, expectedPlayerId) {
    if(!swapTarget) return;
    const {cId, area, idx, playerId} = swapTarget;
    const court = courts.find(candidate => candidate.id === cId);
    const match = court && ['active', 'next'].includes(area) ? court[area] : null;
    if(!match || match.length !== 4 || !Number.isInteger(otherIndex) || otherIndex < 0 || otherIndex > 3 ||
        !match[idx] || match[idx].id !== playerId || match[otherIndex].id !== expectedPlayerId ||
        Math.floor(idx / 2) === Math.floor(otherIndex / 2) ||
        (getCourtMatchType(court, area) === 'X' && match[idx].gender !== match[otherIndex].gender)) return closeSwapModal();
    [match[idx], match[otherIndex]] = [match[otherIndex], match[idx]];
    if(!saveAction(`${courtLabel(cId)} ${area === 'next' ? '다음 대기' : '현재 경기'} 팀 변경`)) return;
    closeSwapModal(); render(); showToast('팀 구성을 변경했습니다.');
}

function doSwap(pId) {
    if(!swapTarget) return;
    const c = courts.find(x=>x.id===swapTarget.cId);
    const replacement = players.find(x=>x.id===pId);
    const oldP = c?.[swapTarget.area]?.[swapTarget.idx];
    if(!replacement || oldP?.id !== swapTarget.playerId) return closeSwapModal();

    const replacementIsPlaying = isPlayerInCourtArea(pId, 'active');
    if(swapTarget.area !== 'next' && replacementIsPlaying) return showToast('게임 중인 선수는 다음 대기에만 넣을 수 있습니다.');
    if(isPlayerInCourtArea(pId, 'next')) return showToast('이미 다음 대기에 배정된 선수입니다.');
    if(!replacementIsPlaying && replacement.status !== 'waiting') return showToast('현재 교체할 수 없는 선수입니다.');

    const restAfterSwap = swapTarget.area === 'next' && document.getElementById('swapRestPlayer').checked &&
        !isPlayerInCourtArea(oldP.id, 'active');
    c[swapTarget.area][swapTarget.idx] = replacement;
    syncPlayerAssignmentStatus(oldP.id, restAfterSwap ? 'resting' : 'waiting');
    syncPlayerAssignmentStatus(pId);
    if(!saveAction(`${courtLabel(c.id)} ${oldP.name} → ${replacement.name} 선수 교체${restAfterSwap ? ' · 휴식' : ''}`)) return;
    closeSwapModal(); render();
    const restNote = restAfterSwap ? ` · ${oldP.name} 선수 휴식` : '';
    const playingNote = replacementIsPlaying ? ` · ${replacement.name} 선수는 현재 게임 중` : '';
    showToast(`교체 완료${restNote}${playingNote}`);
}

function closeSwapModal() {
    document.getElementById('swapModal').style.display='none';
    if(swapTarget && isWaitingCourt(courts.find(court => court.id === swapTarget.cId))) {
        document.getElementById('stagingAutoMatch').focus({preventScroll:true});
    }
    swapTarget = null;
}
