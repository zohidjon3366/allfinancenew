'use strict';
const fs=require('node:fs');
const path=require('node:path');
const {createHash}=require('node:crypto');

const asset=/^\/assets\/img\/(?:news|og)\/[a-z0-9-]+\.(?:jpe?g|png|webp)$/;
const media=/^\/media\/[a-z0-9-]+\.(?:jpe?g|png|webp)$/;
const isCoverPath=p=>typeof p==='string'&&(asset.test(p)||media.test(p));
function coverFile(p,{root=__dirname,mediaDir}={}){
  if(!isCoverPath(p)) return null;
  return media.test(p)?(mediaDir?path.join(mediaDir,path.basename(p)):null):path.join(root,p.slice(1));
}
function imageType(bytes){
  if(bytes.length<12) return '';
  if(bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes.at(-2)===255&&bytes.at(-1)===217)return 'image/jpeg';
  if(bytes.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])))return 'image/png';
  if(bytes.toString('ascii',0,4)==='RIFF'&&bytes.toString('ascii',8,12)==='WEBP')return 'image/webp';
  return '';
}
function digest(bytes){return createHash('sha256').update(bytes).digest('hex');}
function effectiveCover(item, defaults){
  if(isCoverPath(item?.image)) return item.image;
  return defaults.get(item?.id)||'';
}
function readCover(p,dirs){
  const file=coverFile(p,dirs);
  if(!file||!fs.existsSync(file)||!fs.statSync(file).isFile()||fs.statSync(file).size>3_000_000)return null;
  const photoBytes=fs.readFileSync(file),photoMime=imageType(photoBytes);
  return photoMime?{photoBytes,photoMime}:null;
}
module.exports={isCoverPath,coverFile,imageType,digest,effectiveCover,readCover};
