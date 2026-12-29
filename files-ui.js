import {esc,icon,btn} from './ui.js'
import {encode} from './planner.js'
import {backupText,readBackup,fileStem,tripLabel,tripInfo,versions,openVersion,saveVersion,deleteVersion,renameVersion} from './trip-files.js'

const stamp=time=>new Intl.DateTimeFormat('zh-TW',{year:'numeric',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}).format(time)
const errorText='瀏覽器未能寫入這份行程，請先下載 PDF 或 JSON 備份。'
const back=`<button type="button" class="file-back" data-file="back">${icon('chevron-left',16)}回儲存與匯出</button>`
const statusLine='<p id="file-result" role="status" aria-live="polite"></p>'

function localStore(){
  try{
    const store=window.localStorage
    return typeof store.length==='number'?store:null
  }catch{return null}
}
function download(blob,name){
  const url=URL.createObjectURL(blob)
  const a=document.createElement('a')
  a.href=url
  a.download=name
  document.body.append(a)
  a.click()
  a.remove()
  // Keep the object URL valid while the browser transfers the file.
  setTimeout(()=>URL.revokeObjectURL(url),120000)
}
function versionRows(store){
  const items=store?versions(store):[]
  if(!items.length)return '<p class="file-help empty-versions">另存的行程會顯示在這裡，隨時可開啟或重新命名。</p>'
  return items.map(item=>`<div class="version-row" data-version="${esc(item.key)}">
    <button class="version-load" type="button" data-file="open">
      <span><b>${esc(item.name)}</b><small>${esc(stamp(item.time))}</small></span>
      <strong>開啟${icon('chevron-right',16)}</strong></button>
    ${btn('version-manage','管理「'+item.name+'」','ellipsis','data-file="manage"')}</div>`).join('')
}

export function openFiles({trip,days,stored,shared,popup,modal,load,cloud}){
  const store=localStore()
  const query=selector=>modal.querySelector(selector)
  const stem=fileStem(trip)
  const tokens=new AbortController()
  const {signal}=tokens
  let controller,pdfURL,importing=false
  function status(text,problem=false){
    const output=query('#file-result')
    if(!output)return
    output.textContent=text
    output.className=problem?'problem':''
  }
  function show(title,content){
    controller?.abort()
    popup(title,'<section id="trip-files">'+content+'</section>','files-modal')
  }
  function draw(msg=''){
    const local=cloud.active?cloud.dirty:!store||stored===false
    const state=cloud.active?'雲端 · '+esc(cloud.summary):shared?'這是分享副本，請另存版本或下載備份。':
      local?'目前尚未自動儲存，建議先下載備份。':stored?'已自動儲存在這個瀏覽器':'目前是預設行程，編輯後會自動儲存。'
    const label=tripLabel(trip)
    show('儲存與匯出',`<div class="current-file">
        <img alt="" src="assets/${days[0].photo}.jpg">
        <div><strong>${esc(label)}</strong><span>${esc(tripInfo(trip))}</span></div>
      </div>
      <p class="file-state${shared||local?' attention':''}">${icon(shared||local?'info':'circle-check',17)}${state}</p>
      <button type="button" class="file-cloud" data-action="cloud">${icon('cloud',18)}雲端同步與小組共編</button>
      <div class="file-exports">
        <button type="button" id="download-pdf" class="primary" data-file="pdf">${icon('file-down',21)}下載行程 PDF</button>
        <div id="pdf-progress" role="status" aria-live="polite"></div>
        <div class="backup-actions">
          <button type="button" data-file="backup">${icon('file-json')}下載 JSON 備份</button>
          <button type="button" data-file="import">${icon('file-up')}匯入行程</button>
          <input hidden type="file" id="import-file" accept=".json,.pdf,application/json,application/pdf" aria-label="匯入本站下載的 PDF 或 JSON">
        </div>
        <p class="file-help">本站下載的 PDF 和 JSON 都能在其他裝置匯入編輯。檔案含完整行程，不含私人費用、訂房註記、收藏或勾選紀錄。</p>
      </div>
      <form id="save-version">
        <label for="version-name">另存版本</label>
        <div><input id="version-name" type="text" value="${esc(label)}" required maxlength="48" autocomplete="off" placeholder="為行程取個名字">
        <button type="submit" class="primary">${icon('save',17)}儲存</button></div>
      </form>
      ${statusLine}
      <div class="library-label"><h3>已存行程</h3><span>${icon('hard-drive',15)}這個瀏覽器</span></div>
      <div id="version-list">${versionRows(store)}</div>
      <p class="file-help">儲存後繼續編輯不會改動舊版。清除瀏覽資料或關閉私密視窗可能遺失存檔，重要行程請另外下載。</p>`)
    if(msg)status(msg)
    if(!store){
      query('#save-version button').disabled=true
      status(errorText,true)
    }
    query('#save-version').onsubmit=e=>{
      e.preventDefault()
      const name=query('#version-name').value.trim()
      if(!name){status('請先為行程取個名字。',true);return}
      try{
        saveVersion(store,name,trip)
        query('#version-list').innerHTML=versionRows(store)
        status('已另存「'+name+'」，下次可從已存行程開啟。')
        query('#file-result').scrollIntoView({block:'nearest'})
      }catch{status(errorText,true)}
    }
    query('#import-file').onchange=async e=>{
      const input=e.target,file=input.files[0]
      if(!file||importing)return
      importing=true
      controller?.abort()
      const output=query('#pdf-progress')
      output.className=''
      output.textContent='正在讀取行程…'
      try{
        const result=await readBackup(file)
        if(!signal.aborted&&input.isConnected)preview(result,file.name)
      }catch{
        output.textContent='讀不到這份行程。請選擇本站直接下載的 PDF 或 JSON，列印成 PDF 的檔案無法匯入。'
        output.className='problem'
      }finally{input.value='';importing=false}
    }
  }
  function preview(result,name){
    if(!result){status('無法開啟這份行程，原有行程已保留。',true);return}
    const t=result.trip
    const note=result.missing?`<p class="problem">${result.missing} 個美食或住宿地點已不在清單內，會略過這些地點。</p>`:''
    show('開啟行程',`${back}<h3 class="file-title">${esc(name)}</h3>
      <div class="file-info"><b>${esc(tripLabel(t))}</b><p>${esc(tripInfo(t))}</p></div>${note}
      <p>${cloud.active?'開啟後會切回本機，雲端行程不受影響。':''}開啟後會取代目前的個人行程，可立即復原。已存版本、收藏和私人紀錄都會保留。</p>
      ${statusLine}<button type="button" class="primary wide-action" id="load-version">${icon('folder-open')}開啟並繼續編輯</button>
      <button type="button" class="sub-action" data-file="back">取消，保留目前的行程</button>`)
    query('#load-version').onclick=()=>{
      if(cloud.dirty){status('請先回雲端共編處理待同步的修改。',true);return}
      if(load(t))return
      status('無法寫入這個瀏覽器。可以先開啟網址副本，編輯後請下載備份。',true)
      const open=query('#load-version')
      open.textContent='改用網址副本開啟'
      open.onclick=()=>{
        modal.close()
        location.hash='trip='+encode(t)
      }
    }
  }
  function manage(item){
    show('管理存檔',`${back}
      <form id="rename-version"><label for="rename-file">行程名稱</label>
        <input id="rename-file" value="${esc(item.name)}" required maxlength="48" autocomplete="off">
        <button type="submit" class="primary wide-action">儲存名稱</button></form>
      ${statusLine}
      <button type="button" id="remove-version">${icon('trash-2',16)}刪除這個版本</button>`)
    query('#rename-version').onsubmit=e=>{
      e.preventDefault()
      const name=query('#rename-file').value.trim()
      if(!name){status('名稱不可空白。',true);return}
      try{renameVersion(store,item.key,name);draw('已更新名稱。')}
      catch{status('無法更新名稱，請重新開啟存檔清單。',true)}
    }
    query('#remove-version').onclick=()=>{
      show('刪除存檔',`<p>確定要刪除「${esc(item.name)}」嗎？這個版本無法復原，目前的行程與其他版本不受影響。</p>${statusLine}
        <button type="button" class="primary wide-action" data-file="back">取消，保留這個版本</button>
        <button type="button" id="confirm-delete">確認刪除這個版本</button>`)
      query('#confirm-delete').onclick=()=>{
        try{deleteVersion(store,item.key);draw('已刪除選取的存檔。')}
        catch{status('無法刪除，請重新開啟存檔清單。',true)}
      }
    }
  }

  async function pdf(){
    if(controller||importing)return
    const output=query('#pdf-progress'),button=query('#download-pdf')
    controller=new AbortController()
    const task=controller
    const canShow=()=>!task.signal.aborted&&output.isConnected
    const report=msg=>{if(canShow())output.textContent=msg}
    button.disabled=true
    output.className=''
    report('正在準備旅行手冊…')
    try{
      const {makeBook}=await import('./book.js')
      if(!canShow())return
      const blob=await makeBook(trip,days,task.signal,report)
      if(!canShow())return
      if(pdfURL)URL.revokeObjectURL(pdfURL)
      pdfURL=URL.createObjectURL(blob)
      output.innerHTML=`<div class="pdf-ready">${icon('circle-check',17)}PDF 已產生
        <a href="${pdfURL}" download="${esc(stem)}.pdf">再次下載</a>
        <a href="${pdfURL}" target="_blank" rel="noopener">開啟 PDF${icon('external-link',14)}</a></div>`
      button.innerHTML=icon('file-down',21)+'下載行程 PDF'
      download(blob,stem+'.pdf')
    }catch{
      if(!canShow())return
      output.className='problem'
      report('目前無法產生 PDF。請確認連線後再試，或先下載 JSON 備份。')
    }finally{
      button.disabled=false
      if(controller===task)controller=null
    }
  }
  modal.addEventListener('click',e=>{
    const b=e.target.closest('[data-file]')
    if(!b||b.disabled)return
    const action=b.dataset.file
    if(action==='pdf')pdf()
    if(action==='backup')download(new Blob([backupText(trip)],{type:'application/json'}),stem+'.json')
    if(action==='import')query('#import-file').click()
    if(action==='back')draw()
    if(action==='open'||action==='manage'){
      const id=b.closest('[data-version]').dataset.version
      const item=versions(store).find(entry=>entry.key===id)
      if(!item){draw('清單已更新，找不到這份存檔。');return}
      if(action==='open')preview(openVersion(store,id),item.name)
      else manage(item)
    }
  },{signal})
  modal.addEventListener('close',()=>{
    controller?.abort()
    if(pdfURL)URL.revokeObjectURL(pdfURL)
    tokens.abort()
  },{once:true})
  draw()
}
