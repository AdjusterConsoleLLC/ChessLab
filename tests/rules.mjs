import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing'
import {doc,setDoc,updateDoc,getDoc,writeBatch,deleteDoc} from 'firebase/firestore'
const env=await initializeTestEnvironment({projectId:'demo-chesslab',firestore:{host:'127.0.0.1',port:18080}})
const stamp=Date.now(),names=['aa','bb','cc'].map(s=>s+stamp)
try{
const [a,b,c]=await Promise.all(names.map(async name=>{
 const db=env.authenticatedContext(name).firestore()
 const batch=writeBatch(db)
 batch.set(doc(db,'cl_names',name),{uid:name})
 batch.set(doc(db,'cl_accounts',name),{name})
 await batch.commit()
 return db
}))
const pair=names[0]+'~'+names[1]
const link=db=>doc(db,'cl_links',pair)
await assertSucceeds(setDoc(link(a),{sender:names[0],recipient:names[1],accepted:false}))
await assertFails(getDoc(link(c)))
await assertFails(updateDoc(link(a),{accepted:true}))
await assertFails(updateDoc(link(c),{accepted:true}))
await assertFails(getDoc(doc(b,'cl_presence',names[0])))
await assertSucceeds(updateDoc(link(b),{accepted:true}))
await assertSucceeds(getDoc(doc(b,'cl_presence',names[0])))
await assertFails(deleteDoc(link(c)))
await assertSucceeds(deleteDoc(link(a)))
await assertFails(getDoc(doc(b,'cl_presence',names[0])))
console.log('Friend access rules passed')
}finally{await env.cleanup()}
