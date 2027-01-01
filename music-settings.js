(() => {
  const $=s=>document.querySelector(s),panel=$('#music-panel'),file=$('#tribute-file'),status=$('#tribute-status');
  const urls=[];
  function open(value){if(value&&!$('#hand-panel').hidden)$('#close-hands').click();panel.hidden=!value;$('#music-settings').setAttribute('aria-expanded',String(value));(value?$('#select-tribute'):$('#music-settings')).focus()}
  $('#music-settings').addEventListener('click',()=>open(panel.hidden));
  $('#close-music').addEventListener('click',()=>open(false));
  $('#select-tribute').addEventListener('click',()=>file.click());
  file.addEventListener('change',()=>{
    const song=file.files?.[0];if(!song)return;
    const url=URL.createObjectURL(song);urls.push(url);WinterJourney.setTributeMusic(url);
    status.textContent='已选：'+song.name+'。小屋将使用这首歌。';
    $('#restore-tribute').hidden=false;file.value='';
  });
  $('#restore-tribute').addEventListener('click',()=>{WinterJourney.setTributeMusic(null);status.textContent='当前：原配乐';$('#restore-tribute').hidden=true});
  addEventListener('pagehide',()=>urls.forEach(url=>URL.revokeObjectURL(url)));
})();
