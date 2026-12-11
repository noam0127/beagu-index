/* Only public person ID is read. */
(function(){ "use strict"; const host=document.getElementById("politicianProfile"); const render=()=>window.BeaguSchoolAlumni?.renderPerson(host,new URLSearchParams(location.search).get("person_id")); render(); window.addEventListener("pageshow",e=>{if(e.persisted)render();});})();
