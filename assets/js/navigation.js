import{session,api}from'./api.js';
export async function initNavigation(){
  for(const menu of document.querySelectorAll('[data-user-menu]')){
    document.addEventListener('click',event=>{if(!menu.contains(event.target))menu.open=false;});
    menu.addEventListener('keydown',event=>{
      if(event.key==='Escape'&&menu.open){menu.open=false;menu.querySelector('summary').focus();}
    });
  }
  const state=await session();
  for(const name of document.querySelectorAll('[data-user-display]')){
    name.textContent=state.user?.username||'';
    name.title=state.user?.username||'';
    name.hidden=!state.user;
    const summary=name.closest('summary');
    summary.classList.toggle('has-user',Boolean(state.user));
    summary.setAttribute('aria-label',state.user?'Abrir menú de '+state.user.username:'Abrir menú de usuario');
  }
  for(const link of document.querySelectorAll('[data-account-link],.navegacion-principal a[href="login.html"],.navegacion-principal a[href="/login.html"]')){
    if(!link.closest('[data-user-menu]'))link.textContent=state.user?(state.user.role==='admin'?'Panel admin':'Mi cuenta'):'Ingresar';
    link.href=state.user?(state.user.role==='admin'?'/pages/admin.html':'/pages/mi-cuenta.html'):'/index.html?acceso=login';
    if(state.user)delete link.dataset.authOpen;
    else link.dataset.authOpen='login';
  }
  if(state.user&&!document.querySelector('[data-user-menu]')){
    const legacy=document.querySelector('.navegacion-principal ul');
    if(legacy&&!legacy.querySelector('[data-logout]')){
      const item=document.createElement('li'),button=document.createElement('button');
      button.type='button';button.className='nav-logout';button.textContent='Salir';button.dataset.logout='';
      item.append(button);legacy.append(item);
    }
  }
  if(state.user?.role==='admin')for(const link of document.querySelectorAll('nav .nav-button')){
    link.href='/pages/admin.html#reservas';
    link.textContent='Gestionar reservas';
  }
  for(const button of document.querySelectorAll('[data-logout]')){
    button.hidden=!state.user;
    button.addEventListener('click',async()=>{
      button.disabled=true;
      try{await api('/api/auth/logout',{method:'POST'});location.assign('/index.html');}
      catch{button.disabled=false;const label=button.querySelector('span');if(label)label.textContent='Reintentar salida';else button.textContent='Reintentar salida';}
    });
  }
}
