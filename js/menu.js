/* three-dot menu sheet + input menu */
(function(){
const sheet=document.querySelector(".menu-sheet"),scrim=document.querySelector(".menu-scrim");
const setMenu=o=>{sheet?.classList.toggle("open",o);scrim?.classList.toggle("open",o);};
document.querySelectorAll("[data-menu-open]").forEach(b=>b.addEventListener("click",()=>setMenu(true)));
document.querySelectorAll("[data-menu-close]").forEach(b=>b.addEventListener("click",()=>setMenu(false)));
const im=document.querySelector("#inputMenu"),dots=document.querySelector("#inputDots");
dots?.addEventListener("click",e=>{e.stopPropagation();im.classList.toggle("open");});
document.addEventListener("click",e=>{if(im&&!e.target.closest(".composer"))im.classList.remove("open");});
document.querySelector("#micBtn2")?.addEventListener("click",()=>{im.classList.remove("open");document.querySelector("#micBtn")?.click();});
document.querySelector("#themeBtn2")?.addEventListener("click",()=>document.querySelector("#themeBtn")?.click());
document.addEventListener("keydown",e=>{if(e.key==="Escape"){setMenu(false);im?.classList.remove("open");}});
})();
