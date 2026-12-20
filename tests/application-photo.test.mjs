import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import sharp from "sharp";

registerHooks({
  resolve(specifier,context,next){
    if(specifier==="@/lib/application-image")return next(new URL("../src/lib/application-image.ts",import.meta.url).href,context);
    return next(specifier,context);
  }
});

const {validateEvidence}=await import("../src/lib/data/application-upload.ts");
async function photo(format,width=360,height=450){
  const buffer=await sharp({create:{width,height,channels:3,background:"#254836"}})
    .toFormat(format).withMetadata().toBuffer();
  return new File([buffer],"upload."+format);
}

for(const format of ["jpeg","webp","png"]){
  test("passport "+format+" decodes and stored evidence has no EXIF",async()=>{
    const {file,mime}=await validateEvidence(await photo(format),true);
    const info=await sharp(Buffer.from(await file.arrayBuffer())).metadata();
    assert.equal(mime,"image/webp");
    assert.equal(info.width,360);
    assert.equal(info.height,450);
    assert.equal(info.exif,undefined);
  });
}
test("passport rejects wrong proportions, file size, unsupported content and corrupt files",async()=>{
  for(const bad of [await photo("jpeg",299,350),await photo("png",440,320),await photo("webp",300,600),
    new File([new Uint8Array(900001)],"big.jpg"),new File(["%PDF-1.5"],"passport.jpg"),new File(["not an image"],"photo.png")]){
    await assert.rejects(validateEvidence(bad,true));
  }
});
