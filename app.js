// ===== 状態管理 =====
const state = {
    playerId: null,
    playerName: null,
    roomCode: null,
    isHost: false,
    hasVoted: false,
    lastQuestionNumber: -1,
    roomListener: null,
};

let db = null;

// ===== 初期化 =====
document.addEventListener('DOMContentLoaded', () => {
    if (typeof firebase === 'undefined' || !firebase.apps.length) {
        showToast('⚠️ Firebase設定が見つかりません。firebase-config.jsを確認してください');
        console.error('Firebase not initialized. Check firebase-config.js');
        return;
    }
    db = firebase.database();
    state.playerId = getOrCreatePlayerId();

    // ルームコード入力のキャピタライズ
    const codeInput = document.getElementById('room-code-input');
    if (codeInput) {
        codeInput.addEventListener('input', () => {
            codeInput.value = codeInput.value.toUpperCase();
        });
    }
});

// ===== ユーティリティ =====
function getOrCreatePlayerId() {
    let id = localStorage.getItem('oshita_player_id');
    if (!id) {
        id = 'p_' + Date.now() + '_' + Math.random().toString(36).slice(2, 9);
        localStorage.setItem('oshita_player_id', id);
    }
    return id;
}

function generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    return Array.from({ length: 4 }, () => chars[Math.floor(Math.random() * chars.length)]).join('');
}

function showScreen(id) {
    document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
    const el = document.getElementById(id);
    if (el) {
        el.classList.add('active');
        window.scrollTo(0, 0);
    }
}

function showLoading(visible) {
    document.getElementById('loading-overlay').style.display = visible ? 'flex' : 'none';
}

let toastTimer = null;
function showToast(msg, duration = 3000) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), duration);
}

function detachRoomListener() {
    if (state.roomListener && state.roomCode) {
        firebase.database().ref(`rooms/${state.roomCode}`).off('value', state.roomListener);
        state.roomListener = null;
    }
}

// ===== ルーム作成 =====
async function createRoom() {
    const name = document.getElementById('host-name').value.trim();
    if (!name) { showToast('名前を入力してください'); return; }

    showLoading(true);

    try {
        // 未使用のルームコードを探す
        let roomCode;
        let attempts = 0;
        while (attempts < 10) {
            roomCode = generateRoomCode();
            const snap = await db.ref(`rooms/${roomCode}/state`).get();
            if (!snap.exists() || snap.val() === 'ended') break;
            attempts++;
        }

        state.playerName = name;
        state.roomCode = roomCode;
        state.isHost = true;
        state.hasVoted = false;
        state.lastQuestionNumber = -1;

        // Firebaseにルームを作成
        await db.ref(`rooms/${roomCode}`).set({
            createdAt: firebase.database.ServerValue.TIMESTAMP,
            state: 'waiting',
            hostId: state.playerId,
            currentQuestion: '',
            questionNumber: 0,
        });

        // ホストをプレイヤーとして追加
        await db.ref(`rooms/${roomCode}/players/${state.playerId}`).set({
            name,
            joinedAt: firebase.database.ServerValue.TIMESTAMP,
        });

        document.getElementById('display-room-code').textContent = roomCode;
        showScreen('screen-waiting-host');
        attachRoomListener();
    } catch (err) {
        console.error(err);
        showToast('ルームの作成に失敗しました');
    } finally {
        showLoading(false);
    }
}

// ===== ルーム参加 =====
async function joinRoom() {
    const name = document.getElementById('player-name').value.trim();
    const code = document.getElementById('room-code-input').value.trim().toUpperCase();

    if (!name) { showToast('名前を入力してください'); return; }
    if (code.length !== 4) { showToast('4文字のルームコードを入力してください'); return; }

    showLoading(true);

    try {
        const snap = await db.ref(`rooms/${code}`).get();
        if (!snap.exists()) { showToast('ルームが見つかりません'); return; }

        const room = snap.val();
        if (room.state === 'ended') { showToast('このルームはすでに終了しています'); return; }

        state.playerName = name;
        state.roomCode = code;
        state.isHost = (room.hostId === state.playerId);
        state.hasVoted = false;
        state.lastQuestionNumber = -1;

        await db.ref(`rooms/${code}/players/${state.playerId}`).set({
            name,
            joinedAt: firebase.database.ServerValue.TIMESTAMP,
        });

        document.getElementById('waiting-room-code').textContent = `ルームコード: ${code}`;
        showScreen('screen-waiting-player');
        attachRoomListener();
    } catch (err) {
        console.error(err);
        showToast('参加に失敗しました');
    } finally {
        showLoading(false);
    }
}

// ===== リアルタイムリスナー =====
function attachRoomListener() {
    detachRoomListener();
    const ref = db.ref(`rooms/${state.roomCode}`);
    state.roomListener = ref.on('value', snap => {
        const room = snap.val();
        if (!room) return;
        handleRoomUpdate(room);
    });
}

function handleRoomUpdate(room) {
    const players = room.players || {};
    const votes = room.votes || {};
    const playerCount = Object.keys(players).length;
    const votedCount = Object.keys(votes).length;
    const pct = playerCount > 0 ? Math.round(votedCount / playerCount * 100) : 0;

    // プレイヤーリスト更新
    updatePlayerList('player-list-host', players, votes, 'player-count-host');
    updatePlayerList('player-list-player', players, votes, 'player-count-player');

    if (room.state === 'waiting') {
        if (state.isHost) {
            showScreen('screen-waiting-host');
            document.getElementById('display-room-code').textContent = state.roomCode;
        } else {
            showScreen('screen-waiting-player');
        }
        // 次の問題に向けてリセット
        state.hasVoted = false;
    }

    else if (room.state === 'question') {
        if (room.questionNumber !== state.lastQuestionNumber) {
            state.hasVoted = false;
            state.lastQuestionNumber = room.questionNumber;
            if (!state.isHost) {
                document.getElementById('vote-buttons').style.display = 'block';
                document.getElementById('voted-msg').style.display = 'none';
            }
        }

        if (state.isHost) {
            showScreen('screen-question-host');
            document.getElementById('question-text-host').textContent = room.currentQuestion;
            updateProgress('voted-count-h', 'total-count-h', 'progress-fill-h', votedCount, playerCount);
            updateVoteStatusList(players, votes);
        } else {
            showScreen('screen-question-player');
            document.getElementById('question-text-player').textContent = room.currentQuestion;
            updateProgress('voted-count-p', 'total-count-p', 'progress-fill-p', votedCount, playerCount);
        }
    }

    else if (room.state === 'results') {
        showResultsScreen(room);
    }

    else if (room.state === 'ended') {
        detachRoomListener();
        showToast('ゲームが終了しました');
        resetState();
        showScreen('screen-home');
    }
}

function updatePlayerList(listId, players, votes, countId) {
    const el = document.getElementById(listId);
    const countEl = document.getElementById(countId);
    if (!el) return;

    const entries = Object.entries(players);
    el.innerHTML = entries.map(([id, p]) => {
        const isMe = id === state.playerId;
        return `<div class="player-chip ${isMe ? 'me' : ''}">${p.name}${isMe ? ' (自分)' : ''}</div>`;
    }).join('');

    if (countEl) countEl.textContent = entries.length + '人';
}

function updateVoteStatusList(players, votes) {
    const el = document.getElementById('vote-status-list');
    if (!el) return;
    el.innerHTML = Object.entries(players).map(([id, p]) => {
        const voted = votes && votes[id];
        return `<div class="player-chip ${voted ? 'voted' : 'not-voted'}">${p.name}</div>`;
    }).join('');
}

function updateProgress(countId, totalId, fillId, voted, total) {
    const pct = total > 0 ? Math.round(voted / total * 100) : 0;
    const el1 = document.getElementById(countId);
    const el2 = document.getElementById(totalId);
    const el3 = document.getElementById(fillId);
    if (el1) el1.textContent = voted;
    if (el2) el2.textContent = total;
    if (el3) el3.style.width = pct + '%';
}

// ===== ゲーム操作 =====
function randomQuestion() {
    const q = questions[Math.floor(Math.random() * questions.length)];
    document.getElementById('question-input').value = q;
}

async function startRound() {
    const question = document.getElementById('question-input').value.trim();
    if (!question) { showToast('お題を入力してください'); return; }

    showLoading(true);
    try {
        await db.ref(`rooms/${state.roomCode}`).update({
            state: 'question',
            currentQuestion: question,
            questionNumber: firebase.database.ServerValue.increment(1),
            votes: null,
        });
    } catch (err) {
        console.error(err);
        showToast('エラーが発生しました');
    } finally {
        showLoading(false);
    }
}

async function vote(choice) {
    if (state.hasVoted) return;
    state.hasVoted = true;

    document.getElementById('vote-buttons').style.display = 'none';
    document.getElementById('voted-msg').style.display = 'block';

    try {
        await db.ref(`rooms/${state.roomCode}/votes/${state.playerId}`).set(choice);
    } catch (err) {
        console.error(err);
        // ロールバック
        state.hasVoted = false;
        document.getElementById('vote-buttons').style.display = 'block';
        document.getElementById('voted-msg').style.display = 'none';
        showToast('投票に失敗しました');
    }
}

async function revealResults() {
    showLoading(true);
    try {
        const votesSnap = await db.ref(`rooms/${state.roomCode}/votes`).get();
        const playerSnap = await db.ref(`rooms/${state.roomCode}/players`).get();
        const votes = votesSnap.val() || {};
        const players = playerSnap.val() || {};

        const yesCount = Object.values(votes).filter(v => v === 'yes').length;
        const totalVoted = Object.keys(votes).length;
        const totalPlayers = Object.keys(players).length;

        // 個票を削除して集計値だけ保存（プライバシー保護）
        await db.ref(`rooms/${state.roomCode}`).update({
            state: 'results',
            votes: null,
            yesCount,
            totalVoted,
            totalPlayers,
        });
    } catch (err) {
        console.error(err);
        showToast('エラーが発生しました');
    } finally {
        showLoading(false);
    }
}

function showResultsScreen(room) {
    showScreen('screen-results');

    const yesCount = room.yesCount || 0;
    const totalPlayers = room.totalPlayers || Object.keys(room.players || {}).length;
    const noCount = totalPlayers - yesCount;
    const yesPct = totalPlayers > 0 ? Math.round(yesCount / totalPlayers * 100) : 0;
    const noPct = 100 - yesPct;

    document.getElementById('result-question').textContent = room.currentQuestion;
    document.getElementById('result-yes-count').textContent = yesCount;
    document.getElementById('pct-yes').textContent = yesPct + '%';
    document.getElementById('pct-no').textContent = noPct + '%';

    // バーアニメーション（少し遅らせる）
    setTimeout(() => {
        document.getElementById('bar-yes').style.width = yesPct + '%';
        document.getElementById('bar-no').style.width = noPct + '%';
    }, 200);

    // ホスト操作
    document.getElementById('host-controls').style.display = state.isHost ? 'block' : 'none';
    document.getElementById('player-waiting-next').style.display = state.isHost ? 'none' : 'block';

    // 紙吹雪
    if (yesCount > 0 && yesCount < totalPlayers) {
        launchConfetti();
    }
}

async function nextQuestion() {
    document.getElementById('question-input').value = '';
    showLoading(true);
    try {
        await db.ref(`rooms/${state.roomCode}`).update({
            state: 'waiting',
            votes: null,
            yesCount: null,
            totalVoted: null,
            totalPlayers: null,
        });
    } catch (err) {
        console.error(err);
        showToast('エラーが発生しました');
    } finally {
        showLoading(false);
    }
}

async function endGame() {
    if (!confirm('ゲームを終了しますか？\n全員の画面がホーム画面に戻ります。')) return;
    showLoading(true);
    try {
        await db.ref(`rooms/${state.roomCode}`).update({ state: 'ended' });
    } catch (err) {
        console.error(err);
    } finally {
        showLoading(false);
    }
}

function resetState() {
    state.roomCode = null;
    state.isHost = false;
    state.hasVoted = false;
    state.lastQuestionNumber = -1;
}

// ===== 紙吹雪アニメーション =====
function launchConfetti() {
    const colors = ['#6C63FF', '#FF6B6B', '#4ECDC4', '#FFE66D', '#A78BFA', '#FB7185'];
    for (let i = 0; i < 60; i++) {
        setTimeout(() => {
            const piece = document.createElement('div');
            piece.className = 'confetti-piece';
            piece.style.left = Math.random() * 100 + 'vw';
            piece.style.top = '-10px';
            piece.style.background = colors[Math.floor(Math.random() * colors.length)];
            piece.style.width = (Math.random() * 8 + 6) + 'px';
            piece.style.height = (Math.random() * 8 + 6) + 'px';
            piece.style.borderRadius = Math.random() > 0.5 ? '50%' : '2px';
            piece.style.animationDuration = (Math.random() * 2 + 1.5) + 's';
            piece.style.animationDelay = Math.random() * 0.5 + 's';
            document.body.appendChild(piece);
            setTimeout(() => piece.remove(), 4000);
        }, i * 30);
    }
}
