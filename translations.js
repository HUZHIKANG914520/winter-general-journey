document.querySelectorAll('.translation-toggle').forEach(button=>button.addEventListener('click',()=>{
  const scope=button.closest('.copy,.cabin-caption');
  const expanded=button.getAttribute('aria-expanded')!=='true';
  button.setAttribute('aria-expanded',String(expanded));
  scope.classList.toggle('show-translations',expanded);
  button.textContent=expanded?'收起英文':'显示英文';
}));
