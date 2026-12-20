// 오프라인 실행
if('serviceWorker' in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
// 물멍하는 동안 화면이 꺼지지 않게
let lock=null,asking=false;
async function awake(){
  if(lock||asking||document.hidden||!navigator.wakeLock)return;
  asking=true;
  try{lock=await navigator.wakeLock.request('screen');lock.addEventListener('release',()=>{lock=null})}catch(e){lock=null}
  asking=false;
}
awake();
document.addEventListener('visibilitychange',awake);
document.addEventListener('pointerup',awake);
// 두 손가락 확대 때 페이지까지 커지지 않게
document.addEventListener('gesturestart',e=>e.preventDefault());
