// Public approved type illustration reference only; never a remote URL or school identifier.
// The catalog approver must verify rights, non-identification, and actual file digest before approval.
// No asset or catalog is approved by this module.
function readPhotoKey(raw,fail){
  const key=raw.photoKey;
  if(key==null)return null;
  if(typeof key!=="string"||!/^[a-f0-9]{64}$/.test(key))fail();
  return key;
}
function typePhotoPath(key){
  if(typeof key!=="string"||!/^[a-f0-9]{64}$/.test(key))return null;
  return "/assets/school-worldcup/"+key+".webp";
}
export { readPhotoKey, typePhotoPath };
