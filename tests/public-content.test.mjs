import test from 'node:test';
import assert from 'node:assert/strict';
import { publicContent } from '../src/utils/public-content.ts';

test('public projection preserves menus, scopes and media but drops private fields and repeated restaurant data', () => {
 const location={slug:'frisco',name:'Frisco',contactEmail:'team@example.test',privateKey:'secret',reviews:['large detail']};
 const item={name:'Dumplings',price:'12',description:'Pork',tags:['Spicy'],allergensReviewed:false,allergenNotes:'internal rationale',locations:[location],allergens:[{slug:'wheat',name:'Wheat',internalNote:'secret'}],image:{url:'/uploads/a.webp',mime:'image/webp',width:480,height:320,provider_metadata:{private:true},formats:{small:{url:'/uploads/small.webp',width:240,height:160,hash:'internal'}}}};
 const data=publicContent({locations:[location],settings:{contactEmail:'group@example.test',secret:'hidden'},menuCategories:[{name:'Food',menuType:'food',locations:[location],items:[item]}],pages:[{slug:'contact',location,locations:[location],formConfig:{submitLabel:'Send'}}],happenings:[{title:'Special',enabled:true,locations:[location]}],preview:false});
 assert.equal(data.locations[0].contactEmail,'team@example.test');
 assert.deepEqual(data.menuCategories[0].locations,[{slug:'frisco'}]);
 assert.deepEqual(data.menuCategories[0].items[0].locations,[{slug:'frisco'}]);
 assert.equal(data.menuCategories[0].items[0].price,'12');
 assert.equal(data.menuCategories[0].items[0].allergensReviewed,false);
 assert.deepEqual(data.pages[0].location,{slug:'frisco'});
 assert.deepEqual(data.menuCategories[0].items[0].image.formats.small,{url:'/uploads/small.webp',width:240,height:160});
 assert.ok(!JSON.stringify(data).includes('secret'));assert.ok(!JSON.stringify(data).includes('internal'));assert.ok(!JSON.stringify(data).includes('allergenNotes'));
});
test('empty menus and unpublished preview state are not replaced with defaults',()=>{
 const result=publicContent({menuCategories:[],preview:true});assert.deepEqual(result.menuCategories,[]);assert.equal(result.preview,true);assert.equal(result.settings,null);
});

test('coming-soon copy reaches the website without exposing internal location fields', () => {
 const copy = { comingSoonLabel:'Opening this spring', comingSoonTitle:'See you', comingSoonAccent:'soon, Atlanta.', comingSoonDescription:'A new table in {{location}}.' };
 for (const preview of [false, true]) {
  const result = publicContent({ locations:[{slug:'midtown',locationStatus:'coming-soon',...copy,newsletterAccountName:'internal-account'}], preview });
  for (const [field, value] of Object.entries(copy)) assert.equal(result.locations[0][field], value);
  assert.equal(result.locations[0].locationStatus, 'coming-soon');
  assert.equal(result.locations[0].newsletterAccountName, undefined);
  assert.equal(result.preview, preview);
 }
});


test('optional hero videos and fallback images are public for open and coming-soon locations', () => {
 for (const locationStatus of ['open', 'coming-soon']) {
  for (const preview of [false, true]) {
   const result = publicContent({ locations:[{slug:'test',locationStatus,
    heroImage:{url:'/uploads/fallback.webp',mime:'image/webp'},
    heroVideo:{url:'/uploads/hero.mp4',mime:'video/mp4',width:1920,height:1080,provider_metadata:{secret:'private'},createdBy:{email:'private'}}}], preview });
   assert.deepEqual(result.locations[0].heroVideo,{url:'/uploads/hero.mp4',mime:'video/mp4',width:1920,height:1080});
   assert.equal(result.locations[0].heroImage.url,'/uploads/fallback.webp');
   assert.equal(result.preview,preview);
   assert.ok(!JSON.stringify(result).includes('private'));
  }
 }
 assert.equal(publicContent({locations:[{slug:'image-only'}]}).locations[0].heroVideo,null);
});
