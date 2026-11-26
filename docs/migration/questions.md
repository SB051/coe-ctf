# What we must learn once we have production access

Run these against a **restored snapshot**, not the live server, whenever possible. The legacy compose file sets no Mongo auth and publishes no ports (`docker-compose.yml`), so access is `ssh` + `docker exec -it noppakao-mongodb mongosh noppakaodb`. **Ask ops which compose file prod uses** (`docker-compose.yml` port 7080 or `docker-compose.staging.yml` port 10010).

Record every answer in this file under the question.

## A. Environment / size
```js
// Q1 server version + storage
db.version(); db.serverStatus().storageEngine; db.adminCommand({ getCmdLineOpts: 1 })
// Q2 every collection with counts and sizes (including ones not in the models)
db.getCollectionNames().sort().map(c => { const s = db[c].stats(); return { c, count: s.count, sizeMB: +(s.size/1048576).toFixed(1), storageMB: +(s.storageSize/1048576).toFixed(1), idx: s.nindexes } })
// Q3 DB totals
db.stats(1024*1024)
// Q4 GridFS per bucket
;["fs","media"].map(b => db[b+".files"].aggregate([{ $group: { _id: b, n: { $sum: 1 }, totalMB: { $sum: { $divide: ["$length", 1048576] } }, maxMB: { $max: { $divide: ["$length", 1048576] } } } }]).toArray())
// Q5 indexes actually present (unique ones matter)
db.getCollectionNames().map(c => ({ c, idx: db[c].getIndexes().map(i => ({ k: i.key, u: !!i.unique })) }))
// Q6 activity: newest doc per collection (is it still in use? when are the quiet hours?)
db.getCollectionNames().filter(c => !c.startsWith("system.")).map(c => ({ c, last: db[c].find().sort({ _id: -1 }).limit(1).toArray()[0]?._id.getTimestamp() }))
db.transactions.aggregate([{ $group: { _id: { $hour: { $toDate: "$_id" } }, n: { $sum: 1 } } }, { $sort: { _id: 1 } }])
```
Also ask ops: host disk free, whether a backup cron exists (`scripts/backup-mongodb.py`), and the host timezone (`timedatectl`).

## B. Timezone (Q7, decides the -7h rule)
```js
db.transactions.aggregate([{ $sample: { size: 500 } },
  { $project: { skewH: { $divide: [{ $subtract: ["$created_date", { $toDate: "$_id" }] }, 3600000] } } },
  { $group: { _id: { $round: ["$skewH", 0] }, n: { $sum: 1 } } }])
// Expect ~7 if naive Bangkok time stored as UTC. Repeat for users.created_date, events.created_date.
```

## C. Shapes on disk
```js
// Q8 refs stored as DBRef (3) vs ObjectId (7) vs missing, per field
const refType = (c, f) => db[c].aggregate([{ $group: { _id: { $type: "$" + f }, n: { $sum: 1 } } }]).toArray()
;[["users","organization"],["challenges","category"],["challenge_resources","challenge"],["teams","event"],
  ["transactions","event"],["transactions","event_challenge"],["transactions","team"],["transactions","user"],
  ["event_challenges","event"],["course_content","course"],["categories","created_by"]].map(([c,f]) => ({ c, f, t: refType(c,f) }))
// Q9 password formats
db.users.aggregate([{ $project: { t: { $type: "$password" },
  p: { $substrBytes: [{ $cond: [{ $eq: [{ $type: "$password" }, "binData"] }, { $toString: "$password" }, { $ifNull: ["$password", ""] }] }, 0, 7] } } },
  { $group: { _id: { t: "$t", p: "$p" }, n: { $sum: 1 } } }])
// If $toString on binData fails on this version, do it in Python: Counter(bytes(u.get("password", b""))[:7] for u in db.users.find({}, {"password": 1}))
// Q10 every top-level field name per collection (finds legacy/undeclared fields)
db.getCollectionNames().filter(c => !c.startsWith("system.") && !c.endsWith(".chunks")).map(c => ({ c,
  fields: db[c].aggregate([{ $project: { a: { $objectToArray: "$$ROOT" } } }, { $unwind: "$a" }, { $group: { _id: "$a.k", n: { $sum: 1 } } }, { $sort: { _id: 1 } }]).toArray() }))
// Q11 specific suspected legacy fields
db.organizations.countDocuments({ $or: [{ logo: { $exists: 1 } }, { provice: { $exists: 1 } }] })
db.organizations.countDocuments({ image: { $exists: 1 }, logo: { $exists: 1 } })
db.users.countDocuments({ subid: { $exists: 1 } })
db.challenges.countDocuments({ $or: [{ challenge_file: { $exists: 1 } }, { problem_solvers: { $exists: 1 } }, { uploaded_date: { $exists: 1 } }] })
db.events.countDocuments({ publish_date: { $exists: 1 } })
db.media.countDocuments({ $or: [{ ticket: { $ne: null } }, { breach: { $ne: null } }] })
db.media.countDocuments({ is_encrypted: true })
// Q12 OAuth resources: providers and keys inside them
db.users.aggregate([{ $project: { r: { $objectToArray: { $ifNull: ["$resources", {}] } } } }, { $unwind: "$r" },
  { $project: { p: "$r.k", keys: { $map: { input: { $objectToArray: "$r.v" }, in: "$$this.k" } } } },
  { $unwind: "$keys" }, { $group: { _id: { p: "$p", k: "$keys" }, n: { $sum: 1 } } }, { $sort: { _id: 1 } }])
db.oauth2_tokens.aggregate([{ $group: { _id: "$name", n: { $sum: 1 }, users: { $addToSet: "$user" }, minExp: { $min: "$expires" } } }, { $project: { n: 1, users: { $size: "$users" }, minExp: 1 } }])
```

## D. Data quality
```js
// Q13 enum values actually present
;[["users","status"],["users","roles"],["categories","status"],["challenges","status"],["challenges","hard_level"],["challenges","answer_type"],
  ["events","type"],["events","status"],["event_roles","role"],["transactions","type"],["transactions","status"],
  ["course_content","type"],["transaction_course","result"],["transaction_course","type"],["media","status"],["media","type"],["organizations","status"]]
  .map(([c,f]) => ({ c, f, v: db[c].aggregate([{ $unwind: { path: "$" + f, preserveNullAndEmptyArrays: true } }, { $group: { _id: { v: "$" + f, t: { $type: "$" + f } }, n: { $sum: 1 } } }]).toArray() }))
// Q14 uniqueness that Postgres will enforce
db.users.aggregate([{ $group: { _id: { $toLower: { $trim: { input: { $ifNull: ["$email", ""] } } } }, n: { $sum: 1 }, ids: { $push: "$_id" } } }, { $match: { n: { $gt: 1 } } }])
db.users.aggregate([{ $group: { _id: { $toLower: "$username" }, n: { $sum: 1 } } }, { $match: { n: { $gt: 1 } } }])
db.users.countDocuments({ $or: [{ email: "" }, { email: null }, { email: { $exists: false } }] })
db.users.countDocuments({ $expr: { $gt: [{ $strLenCP: { $ifNull: ["$username", ""] } }, 64] } })
db.categories.aggregate([{ $group: { _id: { $toLower: "$name" }, n: { $sum: 1 } } }, { $match: { n: { $gt: 1 } } }])
db.events.aggregate([{ $group: { _id: { $toLower: "$code" }, n: { $sum: 1 } } }, { $match: { n: { $gt: 1 } } }])
db.enroll_course.aggregate([{ $group: { _id: { u: "$user.$id", c: "$course.$id" }, n: { $sum: 1 } } }, { $match: { n: { $gt: 1 } } }, { $count: "dupPairs" }])
db.event_roles.aggregate([{ $group: { _id: { e: "$event.$id", u: "$user.$id" }, n: { $sum: 1 } } }, { $match: { n: { $gt: 1 } } }, { $count: "dupPairs" }])
// Q15 dangling references (template; repeat for each ref in mapping.md)
const dangling = (c, f, target, isDbRef = true) => db[c].aggregate([
  { $match: { [f]: { $ne: null } } },
  { $lookup: { from: target, localField: isDbRef ? f + ".$id" : f, foreignField: "_id", as: "x" } },
  { $match: { x: { $size: 0 } } }, { $count: "n" }]).toArray()
dangling("transactions", "event_challenge", "event_challenges", false); dangling("transactions", "user", "users", false)
dangling("transactions", "team", "teams", false); dangling("users", "organization", "organizations")
dangling("challenges", "category", "categories"); dangling("course", "type", "course_type"); dangling("event_roles", "user", "users")
// GridFS refs
dangling("users", "avatar", "fs.files", false); dangling("teams", "picture", "fs.files", false)
dangling("challenge_resources", "file", "fs.files", false); dangling("media", "file", "media.files", false)
// Q16 embedded legacy URLs in rich text
db.challenges.countDocuments({ description: /\/(media|courses|challenges|teams|accounts)\/[0-9a-f]{24}/ })
db.course_content.countDocuments({ content: /\/(media|courses)\/[0-9a-f]{24}/ })
db.course_content.aggregate([{ $match: { content: /src=|href=/ } }, { $project: { m: { $regexFindAll: { input: "$content", regex: /(src|href)="([^"]+)"/ } } } }, { $unwind: "$m" }, { $group: { _id: { $substrCP: [{ $arrayElemAt: ["$m.captures", 1] }, 0, 30] }, n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 30 }])
// Q17 duplicate first blood
db.transactions.aggregate([{ $match: { status: "first_blood" } }, { $group: { _id: "$event_challenge", n: { $sum: 1 } } }, { $match: { n: { $gt: 1 } } }, { $count: "challengesWithDupFirstBlood" }])
// Q18 score sign violations (min=/max= were never enforced)
db.event_challenges.countDocuments({ $or: [{ first_blood_score: { $lt: 0 } }, { success_score: { $lt: 0 } }, { hint_score: { $gt: 0 } }, { fail_score: { $gt: 0 } }] })
// Q19 team integrity
db.transactions.aggregate([{ $lookup: { from: "events", localField: "event", foreignField: "_id", as: "e" } }, { $unwind: "$e" },
  { $group: { _id: { type: "$e.type", hasTeam: { $ne: [{ $ifNull: ["$team", null] }, null] } }, n: { $sum: 1 } } }])
db.teams.aggregate([{ $match: { status: "active" } }, { $unwind: "$members" }, { $group: { _id: { e: "$event.$id", u: "$members.$id" }, n: { $sum: 1 } } }, { $match: { n: { $gt: 1 } } }, { $count: "usersInMultipleTeamsSameEvent" }])
// Q20 GridFS integrity: chunk count vs expected
db.fs.files.aggregate([{ $lookup: { from: "fs.chunks", localField: "_id", foreignField: "files_id", as: "c" } },
  { $project: { exp: { $ceil: { $divide: ["$length", "$chunkSize"] } }, got: { $size: "$c" } } }, { $match: { $expr: { $ne: ["$exp", "$got"] } } }, { $count: "broken" }])
// (heavy on big buckets: run on the snapshot; repeat for media.*)
// Q21 GridFS orphans
db.fs.files.aggregate([{ $lookup: { from: "users", localField: "_id", foreignField: "avatar", as: "u" } },
  { $lookup: { from: "teams", localField: "_id", foreignField: "picture", as: "t" } },
  { $lookup: { from: "challenge_resources", localField: "_id", foreignField: "file", as: "r" } },
  { $lookup: { from: "organizations", localField: "_id", foreignField: "image", as: "o" } },
  { $match: { u: [], t: [], r: [], o: [] } }, { $group: { _id: null, n: { $sum: 1 }, mb: { $sum: { $divide: ["$length", 1048576] } } } }])
// Q22 baseline numbers for verification (save the outputs)
db.transactions.aggregate([{ $group: { _id: "$event", total: { $sum: "$score" }, n: { $sum: 1 } } }, { $sort: { _id: 1 } }])
```

## E. Decisions the Product Owner must make
1. **Duplicate first blood** (Q17): keep the earliest and demote the rest to success with the score unchanged (proposed), or something else.
2. **Users with empty/duplicate-by-case email** (Q14): merge, placeholder email, or drop.
3. **OAuth linking**: trust email-based linking for which providers. Migrate `resources` PII or not.
4. **Unknown/odd password hashes**: force reset + email campaign wording.
5. **Encrypted media** (`is_encrypted`): there is no decryptor in the code. Drop, keep as opaque, or find the original `EncryptedManager`.
6. **Users in multiple active teams of the same event** (Q19): allowed in the new app?
7. **Duplicate `event_competitors` / `enroll_course`**: dedupe or keep history.
8. **Orphan GridFS files** (Q21): copy, or skip and delete.
9. **Plaintext flags** in `challenges.answer`: keep plaintext or hash.
10. **Retention** of the Mongo snapshot after cutover. Cutover date outside any event.
11. **Score sign violations** (Q18): keep them as history (proposed), or fix them.
