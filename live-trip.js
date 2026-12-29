import {mergeRoutes,readRoute} from './merge.js'

// One serial stream per open itinerary. The local draft always records the
// exact server state it branched from. A stale client never writes blindly.
export class LiveTrip {
  constructor({store,uid,head,apply,status,blocked,fail,read,save,archive}){
    Object.assign(this,{store,uid,head,apply,status,blocked,fail,read,save,archive})
    this.id=head.id
    this.route=head.route
    this.key='taiwan-loop.pending.1.'+uid+'.'+head.id
    this.online=navigator.onLine!==false
    this.persisted=true
    this.attempt=0
    const draft=read(this.key)
    if(draft?.base&&draft?.route){
      try{
        readRoute(draft.route)
        readRoute(draft.base)
        this.route=draft.route
        this.lastDraft=draft
        this.head={...head,rev:0,route:draft.base}
        this.newer=head
      }catch{this.persisted=false}
    }
  }
  start(){
    this.stopWatch=this.store.watch(this.id,head=>this.receive(head),e=>this.error(e),
      this.uid===this.head.owner?null:this.uid,connected=>{
        this.delayed=!connected
        this.publish()
      })
    this.apply(readRoute(this.route),true)
    this.publish()
    this.pump()
  }
  stop(){
    this.closed=true
    this.stopWatch?.()
    clearTimeout(this.timer)
  }
  get dirty(){return !!(this.running||this.ack||this.conflict||this.route!==this.head.route)}
  get state(){
    if(this.conflict)return 'conflict'
    if(!this.online)return 'offline'
    if(this.retry)return 'retry'
    if(this.dirty)return 'saving'
    if(this.newer)return 'incoming'
    if(this.delayed)return 'delayed'
    return 'synced'
  }
  publish(){
    if(!this.closed)this.status(this)
  }
  persist(){
    if(this.closed)return
    if(!this.dirty){
      // A second tab may already have a newer offline draft. Only clear
      // the exact one this tab submitted or recovered.
      const stored=this.lastDraft&&this.read(this.key)
      if(stored&&stored.base===this.lastDraft.base&&stored.route===this.lastDraft.route){
        this.persisted=this.save(this.key,null)
      }
      this.lastDraft=null
      return
    }
    this.lastDraft={base:this.head.route,route:this.route}
    this.persisted=this.save(this.key,this.lastDraft)
  }
  edit(route){
    this.route=route
    this.persist()
    this.publish()
    this.queue(260)
    return this.persisted
  }
  queue(ms=0){
    clearTimeout(this.timer)
    if(!this.closed)this.timer=setTimeout(()=>this.pump(),ms)
  }
  receive(head){
    if(this.closed)return
    if(!this.dirty&&this.retry){this.retry=false;this.publish()}
    if(head.rev<=this.head.rev||head.rev<=(this.newer?.rev??0))return
    this.newer=head
    this.pump()
  }
  connectivity(online){
    this.online=online
    this.retry=false
    this.publish()
    if(online)this.queue()
  }
  error(e){
    if(this.closed)return
    if(['permission-denied','not-found','unauthenticated','route-invalid'].includes(e.code)){
      this.fail(e)
      return
    }
    this.retry=true
    this.publish()
    if(this.online)this.queue(Math.min(30000,1000*2**Math.min(5,this.attempt++)))
  }
  reconcile(head,base=this.head.route,decision){
    const merged=mergeRoutes(base,this.route,head.route,decision!=='remote')
    if(merged.conflicts.length&&!decision){
      this.conflict={head,base,fields:merged.conflicts,details:merged.details}
      this.persist()
      this.publish()
      return false
    }
    const changed=merged.route!==this.route
    this.conflict=null
    this.head=head
    this.route=merged.route
    if(this.newer&&this.newer.rev<=head.rev)this.newer=null
    this.persist()
    if(changed)this.apply(readRoute(this.route),false)
    return true
  }
  resolve(decision){
    if(!this.conflict)return
    const {head,base}=this.conflict
    // Preserve the alternative before the traveller commits a choice.
    const saved=this.archive(readRoute(decision==='local'?head.route:this.route))
    this.reconcile(head,base,decision)
    this.publish()
    this.queue()
    return saved
  }
  async pump(){
    if(this.closed||this.running||this.conflict||this.blocked()){
      this.publish()
      return
    }
    // A response can arrive after a new edit or while a form is open.
    // Apply it relative to the submitted draft, preserving subsequent edits.
    if(this.ack){
      const {head,base}=this.ack
      this.ack=null
      if(!this.reconcile(head,base))return
    }
    if(this.newer&&!this.reconcile(this.newer))return
    if(!this.online||this.head.route===this.route){
      this.persist()
      this.publish()
      return
    }
    this.running=true
    this.retry=false
    this.publish()
    const sent=this.route,base=this.head
    try{
      const result=await this.store.write(this.uid,this.id,base,sent)
      if(this.closed)return
      this.running=false
      this.attempt=0
      this.ack={head:result.head,base:result.stale?base.route:sent}
      this.queue()
    }catch(e){
      this.running=false
      this.error(e)
    }
  }
}
