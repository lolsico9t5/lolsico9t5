// A refresh always starts at the landing section; ordinary anchor navigation is unchanged.
const reloaded=performance.getEntriesByType("navigation")[0]?.type==="reload";
if(reloaded) {
  history.scrollRestoration="manual";
  if(location.hash) history.replaceState(history.state,"",location.pathname+location.search);
  const top=()=>window.scrollTo({top:0,left:0,behavior:"instant"});
  top();
  document.addEventListener("DOMContentLoaded",top,{once:true});
  window.addEventListener("pageshow",event=>{
    if(event.persisted) return;
    top();
    requestAnimationFrame(()=>{top();history.scrollRestoration="auto";});
  },{once:true});
}
if(location.hash.length<2 && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
  document.documentElement.classList.add("awaiting-portrait");
  setTimeout(()=>document.documentElement.classList.remove("awaiting-portrait"),5200);
}
