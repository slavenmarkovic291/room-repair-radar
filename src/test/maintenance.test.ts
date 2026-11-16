import {describe,it,expect} from 'vitest';
import {requestSchema,validatePhotos} from '@/lib/maintenance';
describe('Maintenance reporting',()=>{
 it('requires issue and location',()=>{expect(requestSchema.safeParse({title:'',location:'',description:'',priority:'normal'}).success).toBe(false);});
 it('allows room or non-room locations',()=>{expect(requestSchema.parse({title:'Broken outlet',location:'Lobby',description:'',priority:'urgent'}).location).toBe('Lobby');});
 it('rejects unsafe file types',()=>{expect(()=>validatePhotos([new File(['x'],'file.svg',{type:'image/svg+xml'})])).toThrow();});
});it('accepts phone camera photos reported as image/jpg',()=>{expect(()=>validatePhotos([new File(['x'],'cam.jpg',{type:'image/jpg'})])).not.toThrow();});
