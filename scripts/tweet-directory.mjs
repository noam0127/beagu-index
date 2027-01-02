import fs from "node:fs";
const rows = JSON.parse(
  fs.readFileSync("data/public-compare-school-directory-v1.json"),
).rows;
const schools = new Set(),
  regions = new Set();
for (const [, school, region, office] of rows) {
  schools.add(school);
  if (region) regions.add(region);
  const name = office
    ?.replace(/^.*(?:특별시|광역시|특별자치도|도)(?=.{2,}교육지원청$)/, "")
    .replace(/교육지원청$/, "");
  if (
    name &&
    name.length >= 2 &&
    name.length <= 6 &&
    office.endsWith("교육지원청")
  )
    regions.add(name);
}
fs.writeFileSync(
  "supabase/functions/beagu-tweet-v1/directory.json",
  JSON.stringify({ schools: [...schools], regions: [...regions] }),
);
