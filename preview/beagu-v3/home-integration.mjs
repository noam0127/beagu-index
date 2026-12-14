// DEV-0713: offline-only additive integration candidate; not mounted in the live home.
// verifiedBlob must come from a trusted Git blob read or locally computed Git SHA-1.
export const LIVE_SHA="7f16abf45bbfed06275f229aa79e28bc486fdc62";
export const HOME_BLOB="dd981f61c862526ed85ec2a662357177075b8333";
const ANCHOR="</div></section>\n<style>#homeSchoolResults";
export const ENTRY="\n<!-- DEV-0713: optional 3.0 entry; existing 2.0 search and feed remain unchanged. -->\n<div id=\"beaguV3Entry\" style=\"max-width:520px;margin:8px auto 16px;text-align:center\"><a href=\"preview/beagu-v3/index.html\" referrerpolicy=\"no-referrer\" style=\"display:inline-flex;align-items:center;justify-content:center;min-height:44px;max-width:100%;padding:8px 16px;border:1px solid currentColor;border-radius:12px;color:inherit;text-decoration:none;overflow-wrap:anywhere\">내게 맞는 배구지수 (개발 미리보기)</a></div>\n";
export function buildHomeCandidate(html,verifiedBlob){
 if(typeof html!=="string"||verifiedBlob!==HOME_BLOB)throw Error("unreviewed 2.0 baseline");
 if(html.includes('id="beaguV3Entry"')||html.includes('href="preview/beagu-v3/index.html"'))throw Error("entry already present");
 const markers=['id="homeSchoolSearch"','id="beaguUnifiedToolbar"','id="beaguUnifiedDiscovery"','id="beagu-primary-nav"','id="beaguLevelState"'];
 if(markers.some(x=>html.split(x).length!==2)||html.split(ANCHOR).length!==2)throw Error("unexpected 2.0 structure");
 return html.replace(ANCHOR,'</div></section>'+ENTRY+'<style>#homeSchoolResults');
}
