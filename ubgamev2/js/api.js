/* 서버(Supabase) 통신.
   공개용 키만 사용함. 기록 계산과 검사는 모두 서버에서 처리 */

const sb =
  window.supabase.createClient(
    'https://odocufrmybizooxecphn.supabase.co',
    'sb_publishable_XZGCRCDVWLB-96_NpZQ3sw_3aiD-YhI'
  );


async function retry(times, run){

  for(let i = 0; i < times; i++){

    try {
      const {data,error} = await run();

      if(!error) return {ok:true, data};
    } catch(err) {}

  }

  return {ok:false, data:null};

}


export async function startPlay(nickname){

  const {data} =
    await retry(2, () =>
      sb.rpc('start_play', {
        p_nickname:nickname
      })
    );

  return data && data.dots.length === 30
    ? data
    : null;

}


export async function finishPlay(session, play){

  const {ok} =
    await retry(3, () =>
      sb.rpc('finish_play', {
        p_session:session,
        p_data:play
      })
    );

  return ok;

}


export function submitPlay(nickname, email, session){

  return sb.rpc('submit_play', {
    p_nickname:nickname,
    p_email:email,
    p_session:session
  });

}


export function logAttempt(session, kind){

  sb.rpc('log_attempt', {
    p_session:session,
    p_kind:kind
  }).then(() => {}, () => {});

}


export function loadLeaderboard(){

  return sb
    .from('leaderboard')
    .select('nickname,seconds,is_artist,place')
    .order('is_artist', {
      ascending:false,
      nullsFirst:false
    })
    .order('seconds', {
      ascending:true
    });

}
