/* 게임 화면 (서버 통신은 api.js) */

import {
  startPlay,
  finishPlay,
  submitPlay,
  logAttempt,
  loadLeaderboard
} from './api.js?v=10';


/* =========================
   GAME VARIABLES
========================= */

let nickname = '';

let started = 0;

let timerId = null;

let count = 0;

let record = 0;

let trace = null;

let session = null;

let layout = [];

let finishSaved = false;

const popDot = new WeakMap();


function noteAttempt(key, kind){

  if(!trace) return;

  trace[key]++;

  if(trace[key] > 1 || !session) return;

  logAttempt(session, kind);

}


/* =========================
   SHORTCUT
========================= */

const $ = id =>
  document.getElementById(id);


/* =========================
   BGM
========================= */

function playBGM(){

  const bg =
    $('bgMusic');

  bg.volume = 0.38;

  bg.loop = true;

  bg.play().catch(err => {

    console.log(
      '자동재생이 차단되었습니다. 첫 사용자 입력 후 재생합니다.',
      err
    );

  });

}


/* =========================
   PAGE CHANGE
========================= */

function go(id){

  document
    .querySelectorAll('.screen')
    .forEach(x =>
      x.classList.remove('active')
    );

  $(id).classList.add('active');


  /* 게임 화면에서만 스크롤 잠금 */

  const playing =
    id === 'game';

  document.documentElement
    .classList.toggle('playing', playing);

  if(playing){

    /* 닉네임 키보드를 닫고 화면을 맨 위로 맞춤 */
    if(document.activeElement){
      document.activeElement.blur();
    }

    window.scrollTo(0, 0);

  }

}


/* 게임 중 화면 고정 (iOS 대응)
   게임 화면의 터치를 스크롤로 넘기지 않고,
   손을 뗄 때 처음 누른 단추를 직접 클릭 처리함.
   마우스와 키보드로는 단추를 풀 수 없음. */

const pressed = new Map();

function lockTouch(e){

  if(
    !document.documentElement
      .classList.contains('playing')
  ){
    pressed.clear();
    return;
  }

  if(!e.isTrusted){
    noteAttempt('s', 'script_click');
    return;
  }

  if(e.cancelable) e.preventDefault();

  for(const t of e.changedTouches){

    if(e.type === 'touchstart'){

      const dot =
        t.target.closest &&
        t.target.closest('.dot');

      if(dot){
        pressed.set(t.identifier, {
          dot,
          x:t.clientX,
          y:t.clientY,
          at:e.timeStamp
        });
      }

    } else if(e.type !== 'touchmove'){

      const p =
        pressed.get(t.identifier);

      pressed.delete(t.identifier);

      if(
        e.type === 'touchend' &&
        p &&
        p.dot.isConnected
      ){
        popDot.get(p.dot)(
          p.x,
          p.y,
          e.timeStamp - p.at,
          e.timeStamp
        );
      }

    }

  }

}

['touchstart','touchmove','touchend','touchcancel']
  .forEach(type =>
    $('game').addEventListener(
      type,
      lockTouch,
      { passive:false }
    )
  );

/* 게임판 바깥 여백을 밀어도 움직이지 않게 함 */

document.addEventListener(
  'touchmove',
  e => {

    if(
      e.cancelable &&
      document.documentElement
        .classList.contains('playing')
    ){
      e.preventDefault();
    }

  },
  {
    passive:false
  }
);


document.addEventListener(
  'keydown',
  e => {

    if(
      document.documentElement
        .classList.contains('playing') &&
      ['Tab','Enter',' ','Spacebar'].includes(e.key)
    ){
      e.preventDefault();
      noteAttempt('k', 'keyboard_try');
    }

  },
  true
);


/* =========================
   START GAME
========================= */

async function startGame(){

  nickname =
    $('nicknameInput')
      .value
      .trim();


  if(!nickname){

    $('nickError').textContent =
      '닉네임을 입력해주세요.';

    return;

  }


  if(
    !('ontouchstart' in window) &&
    !(navigator.maxTouchPoints > 0)
  ){

    $('nickError').textContent =
      '공정한 기록을 위해 휴대폰·태블릿 터치로만 참여할 수 있어요.';

    return;

  }


  $('nickError').textContent = '';

  $('playerLabel').textContent =
    nickname;


  /* BGM 재생 */

  playBGM();


  /* 서버 준비가 끝나면 게임 화면으로 이동. 시간은 그 뒤부터 잼 */

  const button = $('startButton');

  if(button.disabled) return;

  button.disabled = true;

  $('nickError').textContent = '준비 중...';

  const opened = await startPlay(nickname);

  button.disabled = false;

  if(!opened){

    $('nickError').textContent =
      '연결이 불안정해요. 잠시 후 다시 눌러주세요.';

    return;

  }

  $('nickError').textContent = '';

  session = opened.id;

  layout = opened.dots;

  finishSaved = false;

  go('game');

  buildGame();

}


/* 화면을 확대해도 단추가 상대적으로 커지지 않게 함.
   보통 휴대폰 화면에서는 항상 56px */

function sizeDots(){

  const size =
    56 * Math.min(1, $('arena').clientWidth / 276) + 'px';

  document
    .querySelectorAll('.dot')
    .forEach(b => {
      b.style.width = size;
      b.style.height = size;
    });

}

window.addEventListener('resize', sizeDots);


/* =========================
   BUILD GAME
========================= */

function buildGame(){

  const a =
    $('arena');


  a.innerHTML = '';

  count = 0;

  record = 0;

  trace = {
    taps:[],
    first:0,
    n:0,
    s:0,
    k:0,
    m:0,
    w:navigator.webdriver === true,
    e:
      /Android|iPhone/.test(navigator.userAgent) &&
      /Win|MacIntel|Linux x86/.test(navigator.platform)
  };

  started =
    performance.now();


  $('timer').textContent =
    '0.000s';


  /* 30개의 단추 생성 */

  for(let i = 0; i < layout.length; i++){

    const b =
      document.createElement('button');


    b.className =
      'dot';


    b.setAttribute(
      'aria-label',
      '단추'
    );


    b.textContent = '';


    /* 서버가 정한 랜덤 위치 */

    b.style.left =
      layout[i][0] + '%';

    b.style.top =
      layout[i][1] + '%';


    b.tabIndex = -1;


    b.addEventListener('click', e => {

      if(!e.isTrusted){
        noteAttempt('s', 'script_click');
        return;
      }

      if(e.detail === 0){
        noteAttempt('k', 'keyboard_try');
        return;
      }

      noteAttempt('m', 'mouse_try');

    });


    /* 단추 풀기 */

    const pop = (x, y, held, stamp) => {

      if(!b.isConnected) return;

      const box =
        a.getBoundingClientRect();

      if(!trace.taps.length) trace.first = stamp;

      trace.n = Math.round(stamp - trace.first);

      trace.taps.push([
        i,
        Math.round(performance.now() - started),
        Math.round(x - box.left - a.clientLeft),
        Math.round(y - box.top - a.clientTop),
        a.clientWidth,
        a.clientHeight,
        Math.round(held * 10) / 10
      ]);

      const sfx =
        $('buttonSfx');


      /* 모바일 기기에서 단추 클릭 시 짧은 진동 */
      if (
        navigator.vibrate &&
        window.matchMedia('(pointer: coarse)').matches
      ) {
        navigator.vibrate(25);
      }

      /* 효과음 */

      sfx.currentTime = 0;

      sfx.volume = 0.65;

      sfx.play().catch(err => {

        console.log(
          '효과음 재생 실패:',
          err
        );

      });


      /* 단추 즉시 제거 */
      b.remove();

      count++;


      /* 30개 모두 제거 */

      if(count === 30){

        finish();

      }

    };


    popDot.set(b, pop);

    a.appendChild(b);

  }


  sizeDots();


  /* 기존 타이머 제거 */

  clearInterval(timerId);


  /* 타이머 시작 */

  timerId =
    setInterval(() => {

      $('timer').textContent =
        (
          (performance.now() - started)
          / 1000
        ).toFixed(3) + 's';

    },20);

}


/* =========================
   FINISH
========================= */

function finish(){

  clearInterval(timerId);


  record =
    Number(
      (trace.taps[trace.taps.length - 1][1] / 1000)
        .toFixed(3)
    );


  $('timer').textContent =
    record.toFixed(3) + 's';

  // 게임 종료 화면에 플레이어의 실제 기록 표시
  $('myRecord').textContent =
    nickname + '님의 기록: ' + record.toFixed(3) + '초';


  sendFinish();


  /*
    BGM을 여기서 끄지 않음.
    게임 종료 후에도 계속 재생.
  */


  setTimeout(() =>
    go('info'),
    300
  );

}


let finishing = null;

function sendFinish(){

  if(finishSaved) return Promise.resolve(true);

  if(finishing) return finishing;

  const id = session;

  const {taps,n,s,k,m,w,e} = trace;

  finishing = (async () => {

    finishSaved =
      await finishPlay(id, {taps,n,s,k,m,w,e});

    return finishSaved;

  })().finally(() => {
    finishing = null;
  });

  return finishing;

}


/* =========================
   SUBMIT SCORE
========================= */

async function submitScore(){

  /* BGM은 계속 재생 */

  const email =
    $('email')
      .value
      .trim()
      .toLowerCase();

  $('infoError').textContent = '';

  /* 이메일 형식 확인 */
  if(
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  ){
    $('infoError').textContent =
      '이메일을 정확히 입력해주세요.';
    $('email').focus();
    return;
  }

  /* 개인정보 동의 확인 */
  if(!$('consent').checked){
    $('infoError').textContent =
      '개인정보 수집 및 이용에 동의해주세요.';
    return;
  }

  $('infoError').textContent = '기록 등록 중...';

  const submitButton = $('submitButton');
  if(submitButton) submitButton.disabled = true;

  try {
    /*
      이메일 하나당 최고 기록 하나만 유지.
      중복 방지와 기록 비교는 Supabase RPC에서 처리.
    */
    if(!trace || count !== 30 || !(await sendFinish())){
      throw new Error('게임 정보를 보내지 못했습니다.');
    }

    const { data, error } =
      await submitPlay(nickname, email, session);

    if(error) throw error;

    if(data === 'blocked'){
      $('infoError').textContent =
        '1초 미만 기록은 등록할 수 없어요. 다시 도전해주세요.';
      return;
    }

    if(data === 'held'){
      const last = trace.taps[trace.taps.length - 1];

      $('infoError').textContent =
        last[4] < 240 || last[5] < 300
          ? '화면이 작아 운영진 확인 후 랭킹에 반영됩니다. 휴대폰을 세로로 들고 확대 없이 하면 바로 등록돼요.'
          : '기록이 접수됐어요. 운영진 확인 후 랭킹에 반영됩니다.';
      return;
    }

    if(data === 'kept'){
      $('infoError').textContent =
        '기존 최고 기록이 더 빨라 기록을 유지했어요.';
    } else if(data === 'updated'){
      $('infoError').textContent =
        '최고 기록을 갱신했어요!';
    } else {
      $('infoError').textContent =
        '기록이 등록됐어요!';
    }

    await showLeaderboard();

  } catch(error) {
    console.error('기록 등록 오류:', error);

    $('infoError').textContent =
      '연결이 불안정해 등록하지 못했어요. 잠시 후 다시 눌러주세요.';
  } finally {
    if(submitButton) submitButton.disabled = false;
  }
}

/* =========================
   LEADERBOARD
========================= */

async function showLeaderboard(){

  /*
    BGM을 끄지 않음.
  */


  go('leaderboard');


  $('board').innerHTML =
    '불러오는 중...';

  $('artistBoard').innerHTML =
    '불러오는 중...';


  const {data,error} =
    await loadLeaderboard();


  /* 오류 */

  if(error){

    $('board').innerHTML = '';

    $('artistBoard').innerHTML = '-';

    $('boardError').textContent =
      '랭킹을 불러오지 못했습니다.';

    console.error(error);

    return;

  }


  $('boardError').textContent = '';


  /* 기록 없음 */

  if(
    !data ||
    data.length === 0
  ){

    $('board').innerHTML =
      '아직 등록된 기록이 없습니다.';

    $('artistBoard').innerHTML =
      '아티스트 기록이 없습니다.';

    return;

  }


  /*
    1) 전체 기록을 빠른 순으로 정렬해 실제 순위를 매김
    2) 아티스트(is_artist = true)는 실제 순위와 함께
       별도의 ARTIST 영역에 항상 고정
    3) TOP 10에는 전체 참가자의 실제 1~10위를 표시
  */

  const ranked =
    [...data]
      .sort((a,b) =>
        Number(a.seconds) - Number(b.seconds)
      )
      .map((r,i) => ({
        ...r,
        place: Number(r.place) || i + 1
      }));

  const artists =
    ranked.filter(r =>
      r.is_artist === true
    );

  const rankRow = r => `

      <div class="rank${r.place <= 3 ? ' top3' : ''}">

        <span>
          ${r.place}.
          ${escapeHtml(r.nickname)}
        </span>

        <b>
          ${Number(r.seconds).toFixed(3)}s
        </b>

      </div>

    `;


  /* 아티스트 고정 영역 */

  $('artistBoard').innerHTML =
    artists.map(rankRow).join('') ||
    '아티스트 기록이 없습니다.';


  /* TOP 10 표시 */

  $('board').innerHTML =
    ranked.filter(r => r.place <= 10).map(rankRow).join('');

}


/* =========================
   HTML ESCAPE
========================= */

function escapeHtml(s){

  return s.replace(
    /[&<>'"]/g,

    c => ({

      '&':'&amp;',

      '<':'&lt;',

      '>':'&gt;',

      "'":'&#39;',

      '"':'&quot;'

    }[c])

  );

}


/* =========================
   PAGE LOAD
   타이틀 화면부터 BGM 재생 시도
========================= */

window.addEventListener(
  'DOMContentLoaded',
  () => {

    playBGM();

  }
);


/* =========================
   첫 사용자 입력 시 BGM 재생
   자동재생 차단 대비
========================= */

document.addEventListener(
  'click',
  () => {

    const bg =
      $('bgMusic');

    if(bg.paused){

      bg.play().catch(() => {});

    }

  },
  {
    once:false
  }
);


/* 화면 버튼에서 사용하는 함수만 공개 */

Object.assign(window, {
  go,
  startGame,
  submitScore,
  showLeaderboard
});
