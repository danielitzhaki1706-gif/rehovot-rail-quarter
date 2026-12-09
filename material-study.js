const slider=document.getElementById('material-range');
slider.addEventListener('input',()=>{document.getElementById('material-image').style.setProperty('--split',slider.value+'%');
slider.setAttribute('aria-valuetext',slider.value+' אחוזים ממבט המקור');});
