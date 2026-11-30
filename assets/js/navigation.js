import{session,api}from'./api.js';
export async function initNavigation(){
  const state=await session();
  for(const link of document.querySelectorAll('[data-account-link],.navegacion-principal a[href="login.html"],.navegacion-principal a[href="/login.html"]')){
    link.textContent=state.user?(state.user.role==='admin'?'Panel admin':'Mi cuenta'):'Ingresar';
    link.href=state.user?(state.user.role==='admin'?'/pages/admin.html':'/pages/mi-cuenta.html'):'/pages/login.html';
  }
  if(state.user){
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
      catch{button.disabled=false;button.textContent='Reintentar salida';}
    });
  }
}
