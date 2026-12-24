(() => {
  const themes = [
    ["premium","Premium","Azul profundo e menta","#071622","#66efbe"],
    ["minimal","Minimalista","Branco e azul","#ffffff","#174fde"],
    ["birds","A dois","Lavanda e pêssego","#fff8f4","#802583"],
    ["panda","Pandas","Lavanda e bambu","#fff9f5","#653580"]
  ];
  const key = "financas:tema:v1";
  const picker = document.createElement("dialog");
  picker.id="themes";
  picker.setAttribute("aria-labelledby","themeTitle");
  picker.innerHTML = `<h2 id="themeTitle">Tema</h2>
    <p>Escolha o visual deste aparelho.</p>
    ${themes.map(([id,label,detail,bg,tone])=>`<button data-choice="${id}">
      <i style="background-color:${bg};color:${tone}"></i>
      <span>${label}<small>${detail}</small></span></button>`).join("")}
    <button class="btn" id="themeDone">Concluir</button></dialog>`;
  document.body.append(picker);
  function apply(value) {
    const [id,label,,bg]=themes.find(t=>t[0]===value) || themes[1];
    document.documentElement.dataset.theme=id;
    document.querySelector('meta[name="theme-color"]').content=bg;
    for(const b of picker.querySelectorAll("[data-choice]"))
      b.setAttribute("aria-pressed",String(b.dataset.choice===id));
    document.querySelectorAll(".themeName").forEach(n=>n.textContent=label);
  }
  let initial;
  try { initial=localStorage.getItem(key); } catch {}
  apply(initial);
  document.addEventListener("click",e=>{
    if(e.target.closest("[data-theme-open]")){
      picker.showModal();
      picker.querySelector('[aria-pressed=true]').focus();
    }
  });
  picker.addEventListener("click",e=>{
    const choice=e.target.closest("[data-choice]");
    if(choice){
      apply(choice.dataset.choice);
      try { localStorage.setItem(key,choice.dataset.choice); }
      catch { picker.querySelector("p").textContent="Não foi possível salvar. Tema aplicado nesta sessão."; }
    }
    if(e.target.id==="themeDone") picker.close();
  });
})();
