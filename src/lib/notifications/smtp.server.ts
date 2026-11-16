import { mailSchema } from './rules';
import { z } from 'zod';
type Socket={readable:ReadableStream<Uint8Array>;writable:WritableStream<Uint8Array>;close:()=>Promise<void>;startTls:()=>Socket};
// Runtime-provided module: resolved only in the published Worker, never browser code.
export async function sendSmtp(settings:z.infer<typeof mailSchema>,to:string,subject:string,body:string){
 mailSchema.parse(settings);z.string().email().parse(to);
 const runtimeModule='cloudflare:sockets';
 const {connect}=await import(/* @vite-ignore */ runtimeModule) as {connect:(address:{hostname:string;port:number},options:{secureTransport:string})=>Socket};
 let socket=connect({hostname:settings.host,port:settings.port},{secureTransport:settings.security==='tls'?'on':'starttls'});
 let reader=socket.readable.getReader(),writer=socket.writable.getWriter(),buffer='';
 const timeout=setTimeout(()=>{void socket.close();},12000);
 async function reply(){for(;;){const lineEnd=buffer.indexOf('\r\n');if(lineEnd>=0){const line=buffer.slice(0,lineEnd);buffer=buffer.slice(lineEnd+2);if(/^\d{3} /.test(line))return Number(line.slice(0,3));continue;}const r=await reader.read();if(r.done)throw new Error('SMTP connection closed');buffer+=new TextDecoder().decode(r.value);if(buffer.length>20000)throw new Error('SMTP response too large');}}
 async function command(text:string,codes:number[]){await writer.write(new TextEncoder().encode(text+'\r\n'));const code=await reply();if(!codes.includes(code))throw new Error(`SMTP rejected (${code})`);}
 try{
 if(await reply()!==220)throw new Error('SMTP greeting rejected');
 await command('EHLO hotel-suite',[250]);
 if(settings.security==='starttls'){await command('STARTTLS',[220]);reader.releaseLock();writer.releaseLock();socket=socket.startTls();reader=socket.readable.getReader();writer=socket.writable.getWriter();buffer='';await command('EHLO hotel-suite',[250]);}
 await command('AUTH LOGIN',[334]);await command(Buffer.from(settings.username).toString('base64'),[334]);await command(Buffer.from(settings.password).toString('base64'),[235]);
 await command(`MAIL FROM:<${settings.sender_email}>`,[250]);await command(`RCPT TO:<${to}>`,[250,251]);await command('DATA',[354]);
 const content=[`From: =?UTF-8?B?${Buffer.from(settings.sender_name).toString('base64')}?= <${settings.sender_email}>`,`To: <${to}>`,`Subject: =?UTF-8?B?${Buffer.from(subject).toString('base64')}?=`,'MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',Buffer.from(body).toString('base64').match(/.{1,76}/g)?.join('\r\n')??''].join('\r\n');
 await command(content+'\r\n.',[250]);
 // Once accepted, QUIT failure must not mark the email failed and cause a duplicate retry.
 await command('QUIT',[221]).catch(()=>{});
 }finally{clearTimeout(timeout);reader.releaseLock();writer.releaseLock();await socket.close().catch(()=>{});}
}
