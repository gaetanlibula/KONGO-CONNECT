let owner:string|null=null;

export function claimMicrophone(value:string) {
  if(owner!==null) return false;
  owner=value;
  return true;
}

export function releaseMicrophone(value:string) {
  if(owner===value) owner=null;
}

export function microphoneBusy() {
  return owner!==null;
}
