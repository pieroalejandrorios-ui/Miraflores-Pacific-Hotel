import{initNavigation}from'./navigation.js';
import{message}from'./api.js';
async function start(){
  try{
    await initNavigation();
    if(document.querySelector('[data-auth-form]'))await(await import('./auth.js')).initAuth();
    if(document.querySelector('[data-booking-form]'))await(await import('./reservations.js')).initBooking();
    if(document.querySelector('[data-account]'))await(await import('./reservations.js')).initAccount();
    if(document.getElementById('formLibroReclamaciones'))await(await import('./complaints.js')).initComplaints();
    if(document.querySelector('[data-admin]'))await(await import('./admin.js')).initAdmin();
  }catch(error){
    const notice=document.querySelector('[data-form-message],[data-admin-message],[data-account-message],[data-claim-message]');
    if(notice)message(notice,error.message,true);
    for(const button of document.querySelectorAll('form button[type=submit]'))button.disabled=true;
  }
}
start();
