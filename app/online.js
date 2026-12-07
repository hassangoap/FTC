(function(){
  'use strict';
  if(window.self!==window.top)return;
  let installPrompt;
  const footer=document.querySelector('.page-footer');
  if(footer){const label=footer.lastElementChild;label.id='online-status';label.setAttribute('role','status');}
  const update=()=>{const label=document.getElementById('online-status');if(label){label.textContent=navigator.onLine?'FTC Online · متصل بالإنترنت':'الاتصال بالإنترنت مقطوع · احتفظ بالمسودات';label.classList.toggle('offline',!navigator.onLine);}};
  window.addEventListener('online',update);window.addEventListener('offline',update);update();
  if('serviceWorker' in navigator)navigator.serviceWorker.register('/sw.js').catch(()=>{});
  window.addEventListener('beforeinstallprompt',event=>{
    event.preventDefault();installPrompt=event;if(document.getElementById('install-ftc')||!footer)return;
    const button=document.createElement('button');button.id='install-ftc';button.className='text-button';button.type='button';button.textContent='تثبيت FTC';
    button.addEventListener('click',async()=>{if(!installPrompt)return;await installPrompt.prompt();await installPrompt.userChoice;installPrompt=null;button.remove();});footer.append(button);
  });
  window.addEventListener('appinstalled',()=>{document.getElementById('install-ftc')?.remove();installPrompt=null;});
})();
