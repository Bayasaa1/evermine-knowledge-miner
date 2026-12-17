# Evermind UX аудит · 2026-12-17

## A. Бодит эвдрэл ба ажиллахгүй үйлдлүүд (Broken Flows, Dead Clicks, Console/Network Errors, State Bugs)

**Нэн түрүүнд** урилга хуулагдаагүй байхад амжилт зарладаг алдаа, утаснаас холбогч нэмэхэд маягт дэлгэцийн доор нээгддэг асуудлыг засах хэрэгтэй.

**Арга.** bun run dev, localhost:8080, Playwright Chrome, 1440×900 ба touch/mobile 360×800. Android нь эмуляц. Зочны 11 зам × 2 хэмжээний visual-audit тайланд 0 зөрчил. Settings-ийн хэл бүрийг гүйлгэж дээд, доод ирмэг дээр даралт хүрэхийг шалгав. Тусдаа туршилтад Supabase session, хоосон жагсаалтууд, нэг эзэнтэй өрөөг дуурайлгав. Browser-ийн гадаад хүсэлтүүдийг орлуулж, server function-д хоосон массив өгөх болон хүсэлт таслах хувилбаруудыг туршсан. SSR тусдаа ажилласан. Нэвтэрсэн бүх төлөвт 0 зөрчил гэсэн дүгнэлт хийгээгүй.

|Түвшин, файл|Давтах алхам ба үр дүн|Шалтгаан, хязгаар|
|---|---|---|
|P1 · src/routes/chats.$roomId.tsx 1265–66|Room settings → DEMO123. Clipboard бичилтийг зориуд reject хийхэд 360, 1440 дээр pageerror болон “Copied” зэрэг гарсан.|writeText Promise-ийг хүлээлгүй toast.success дууддаг. “Invite link” нь зөвхөн invite_code хуулдаг. Join талд код шаардана.|
|P1 · src/components/connectors-hub.tsx 490, 701–732|Settings → Connectors & Agents → Add connector. 360 дээр товч алга болж загварууд үлдэнэ. Save connector DOM-д байгаа ч эхний дэлгэцэд харагдахгүй. Notion, Slack / Discord, Read-Only Docs загварууд мөн маягт үүсгэнэ.|formOpen блок бүх загварын дараа. Шинэ хэсэг рүү фокус шилжихгүй. 1440 дээр маягтын эхлэл харагдана.|
|P2 · src/components/mining-master-controls.tsx 57|Nothing is waiting to be mined үед Clear / Cancel Queued Backlog дарахад хүлээгдэж буй болон түр зогсоосон бүх ажлыг цуцлах баталгаа нээгдсэн. Cancel дарсан.|disabled зөвхөн isPending шалгадаг. Хоосон туршилтын жагсаалт дээр давтсан.|
|P2 · src/routes/settings.tsx 102–105, src/routes/vaults.tsx 35–36, 79–86|Vault & Personas, Saved хоёр ижил /vaults руу заана. Saved Minds доор харагддаг ч шууд очих төлөвгүй.|Кодын шалгалт. validateSearch зөвхөн create=persona авдаг.|
|P2 · src/components/notification-center.tsx 305|Зочин хонх дарахад “Sign in to see your notifications” ба хаах товч гарна. Нэвтрэх холбоос алга.|signedOut салаа зөвхөн p. Эхлээд хааж Profile олох хэрэгтэй.|
|Local · src/routes/auth.tsx 179–184|Зочин → Google, Apple тус бүр /~oauth/initiate дээр 404. Хоёр хэмжээ дээр давтав.|Lovable OAuth замыг dev сервер үйлчлэхгүй байна. Нийтэлсэн орчны callback-ийг эндээс дүгнэхгүй.|
|Дахин шалгах · src/routes/persona.$id.tsx, src/routes/project.$id.tsx, src/routes/u.$handle.tsx|Туршилтын UUID, /u/test рүү шууд ороход HTTP 500, React concurrent rendering recovery, Try again гарсан.|SSR алдааны үндсэн шалтгаан тогтоогдоогүй. Бодит ID болон байхгүй ID-г staging дээр харьцуул.|
|Mock нөлөө · src/components/token-usage-panel.tsx 177–184, src/routes/settings.tsx earnings|Буруу бүтэцтэй mock үед Keys → totalCalls, payout → rows undefined, Query data cannot be undefined, Try again. Дахин дарахад мөн адил.|load үр дүн undefined бол meters.totalCalls уншихад унадаг. Хүсэлтийг таслахад Keys, payout хоёул нээгдсэн. Бодит API ийм өгөгдөл буцаадаг эсэх тодорхойгүй.|

**Хамрах хүрээ.** Бүх товч, өгөгдөлтэй төлөв, эрхийн бүх хослолыг бүрэн шалгаагүй. Маягт харагдсан нь хадгалалт амжилттайг батлахгүй.

|Дэлгэц|Үзсэн, дарсан|Батлагдаагүй|
|---|---|---|
|Home, Explore, Search|Хоосон feed, хонх, example → No matches, Top, Videos, Creators, Projects, Topics|Бодит бичлэг, дараалал, reaction, share, үр дүнгээс шилжих|
|Auth|Creator-аас Auth, signup, magic link, invalid email → @ шаардсан browser validation, OAuth 404|И-мэйл илгээх, сэргээх, OAuth буцах|
|Chats, Assistant|Edit → Done/Delete, New group → Create/Join, New message → хайлт, Add story, текст, Autonomous Task, Attach Minds → No matching Minds|Бодит DM, AI хариу, quota, run approval, агентын түүх|
|Room|Өрөөгүй үеийн буцах холбоос, эзний өрөө, settings, clipboard denial, media, Chat tools → Share a Mind / AI Assistant & Operator tools|Олон гишүүн, moderator, turn, export, устгал, realtime, дуудлага|
|Creator, Vaults|Mind төрлүүд сонгох, Continue → key алхам, Create persona → нэр ба avatar|Түлхүүртэй дараагийн алхмууд, publish, бодит persona, map, challenge, засвар|
|Mining|Upload File, Record Live → Camera/Screen, YouTube Link → importer холбоос, Show → Hide, цуцлах dialog|Камер, дэлгэцийн зөвшөөрөл, upload, cron, repair, явц|
|Settings|Хайлт → No settings match, Edit Profile, password, English → Монгол, Story archive, interests, People-ийн 3 таб, payout, About, Sign out баталгаа, хонх|Нууц үг, зураг, сонголт хадгалах, theme persistence, logout дуусгах, төлбөр|
|Keys, Connectors|Дөрвөн Add маягт, provider сонголт, хоосон түлхүүрийн төлөв, Add connector ба гурван загвар|Нууц оруулах, Test & save, бусад preset, MCP, webhook, Auto-Run|
|Profile, Community, Notifications|Edit, Share, Projects, Saved, story болон зураг/клип нэмэх товч, хоосон пост ба drawer|OS share, нийтлэх, comment, like, block, уншсан төлөв|
|Бусад|Динамик public замын алдаа|Admin, OAuth consent, төлбөртэй контент, бүх хэл, гарын удирдлага|

## B. Android (360px) & Desktop (1440px) нэвтэрсэн дэлгэцийн харагдацын асуудлууд

Үндсэн агшнуудын document scrollWidth 360, 1440 байв. Доторх текст шахагдах, дараагийн үйлдэл доор нуугдахыг энэ тоо илрүүлэхгүй.

|Дэлгэц|360×800|1440×900|
|---|---|---|
|Home / Search / Community|Хоосон feed дээр доод дүрсүүд гол чиглүүлэгч. Community дээр Add story, зураг, идэвхгүй Post зэрэгцэнэ.|Хоосон жагсаалт дээр жишээ дутагдана. Контенттой үеийн зайг үнэлээгүй.|
|Creator · src/components/create-wizard.tsx|Dashboard, 1–4, Step 1 of 4, дөрвөн Mind. Continue дарахад Required Gemini тайлбарын дор бусад provider-ийн Add түрүүлж харагдана.|Алхмуудын зай хангалттай. Progress тоо, алхмын дугаар давхардана.|
|Mining|Record Live хоосон preview, Start recording, LIVE тэмдэг, ажилгүй мэдээ, улаан цуцлалт нэг дор. YouTube Link нь URL талбарын оронд дахин шилжих товч.|Өргөн drop zone доор хамгийн тод үйлдэл нь хоосон queue цуцлах.|
|Assistant · src/routes/chats.assistant.tsx|Model, Override, API Keys, Attach Minds бичих талбараас түрүүлнэ. Autonomous Task дээр Recent runs, Manage connectors гарчгийн зайг шахаж тайлбар нэг хоёр үгээр олон мөр болсон. Run Agent доор үлдэнэ.|Хэлний товч чат дотор хэвээр. Горим солих таб ба ижил зорилготой том товч давхарддаг.|
|Chats / Room|New group нь Create ба Join хоёрыг дэлгэнэ. Operator, Moderator нэр солихоос өмнө байна. MD, JSON, Delete group ойрхон.|Өрөөний нарийн багана зүүн талдаа, баруун тал сул. Урилга ба удирдлагын олон тохиргоо ижил түвшинд.|
|Vaults / Profile|Create persona дарахад нэр, avatar, Create persona нэг мөрөнд шахагдаж placeholder бүрэн уншигдахгүй. Хоосон Saved Minds дор Studio руу чиглүүлнэ.|Personas, Projects, Saved хоосон үед аль нь эхлэл болох нь тодорхойгүй.|
|Settings / Security|Account details & security, Account & security мөрүүд өөр үйлдэлтэй. Нэг нь Edit Profile, нөгөө нь password. Archive хоосон үед Back to profile гарна.|Хоёр баганад бүлэглэсэн. Language цэс гүйлгэж бүх сонголтод хүрсэн.|
|Interests / People / About / Payout|Interests дээр тогтмол Skip, 0/3, Tune my feed хэсгийн цаана чипүүд үргэлжилдэг. People гурван таб багтсан. About богино. Wallet дээр таван Save давтагдана.|Хүмүүс байхгүй үед хайлт ба 0 тоотой табууд үлдэнэ. Payout сонголт шинэ бүртгэлд ил байна.|
|Keys / Connectors|Add дарсны дараа provider жагсаалт эхний дэлгэцийг эзэлнэ. Connector тайлбар Add товчны хажууд нарийн баганад шахагдана.|Хоёр багана загварууд уншихад хялбар ч Add хийхэд загварууд маягтаас түрүүлдэг.|
|Notifications|Зочны drawer-д текст, X л байна.|Хонх олдоно. Бодит урт гарчиг, badge давхцлыг батлаагүй.|

## C. "Юу ч мэдэхгүй хүн" ороод гацах цэгүүд & Минималист хасах жагсаалт (Beginner UX & Simplification Plan)

**10 секундийн зорилт.** Зочин “Видео үзэх” эсвэл “Асуулт асуух”-ыг шууд олно. Бүтээгч “Видео нэмэх” дарсны дараа ямар түлхүүр яагаад хэрэгтэйг нэг өгүүлбэрээс ойлгоно. Бодит анхны хэрэглэгчээр хугацаалж батлаагүй.

|Хаана|Хасах / нэгтгэх|Advanced руу шилжүүлэх|Энгийн болгох|
|---|---|---|---|
|Feed / Search|Хоосон feed-ийн чиглэлгүй төгсгөл|Topics, Projects шүүлтүүрийг More дотор турших|Жишээ хайлт, шүүлтүүр арилгах|
|Assistant|Switch to Autonomous Task давхар товч|Model, Override, Operator Mind, System Architect, frameworks, recent runs|Асуух, Даалгавар өгөх, Эх сурвалж сонгох|
|Room|Invite link нэр|Moderator, Who speaks, Max Minds per round, MD/JSON|Урилгын код, Гишүүн нэмэх, Бүлгийн нэр эхэнд. Устгахыг тусгаарлах|
|Creator|Dashboard, давхар алхмын тоо|Robot Brain, Movement, Gaming|“Видеоноос асуултад хариулах туслах үүсгэе”. Gemini авах, нэмэх ганц дараалал|
|Vaults|Saved ижил замын давхардал|Core Brain, topic growth, fusion, challenge, repair|Vault → Миний сан, Persona → Дүр, Mind → Видеоноос сурсан туслах, Project → Цуврал|
|Mining|Ажилгүй үед Clear, LIVE|Log, queue, backlog, checkpoint, lease|“Видео боловсруулж байна”, дууссан хэсэг. YouTube → “Studio-д холбоос оруулах”|
|Settings|Account давхар нэр, Posts товчлол|Payout Wallets, USDT, TRC-20, SOL-ийг орлого тохируулах үед|Профайл засах, Нууц үг солих, Хэл, Харагдац|
|Keys|Эхний алхамд олон Add|Smart split, stand-in, best partner, OpenRouter, model ID, provider баг|AI үйлчилгээний түлхүүр. Зардал, үлдэгдэл, шалгах алхмыг ил тод үлдээх|
|Connectors|MCP тэмдэг ба нэрийн давталт|Webhook, endpoint, bearer, HMAC, Trusted Auto-Run|“Апп холбох”. Юу унших, бичихийг харуулах. Зөвшөөрөл, баталгааг үргэлж ил байлгах|
|Profile / Community / Notifications|Хоосон тоон үзүүлэлтүүдийн өрсөлдөөн|Creator статистик|“Анхны пост бичих”, “Нэвтрэх”, “Видео нэмэх” гэсэн төлөвт тохирох нэг үйлдэл|

## D. Эрэмбэлсэн Засварын Төлөвлөгөө (Prioritized Fix Batches 1–3)

2026-12-17 · Дээрх A–C хэсгүүд анхны аудитын үеийн төлөвийг харуулна.

- [x] Batch 1 · Урилгын код, холбогчийн фокус, хоосон дараалал, өрөөний удирдлага, 404 болон дутуу өгөгдлийн хамгаалалт.
- [x] Batch 2 · Профайл ба нууц үг, Saved холбоос, нэг хадгалах товч, зочны нэвтрэх холбоос, гар утасны дүр үүсгэх маягт, хэлний товч.
- [x] Batch 3 · Chat / Task, Gemini эхлэл, нэмэлт хэрэгслийн Дэлгэрэнгүй цэс.

360×800, 1440×900 дээр зочны 22 шалгалт зөрчилгүй. Дуурайлгасан бүртгэлээр хоёр хэмжээнд үндсэн үйлдлүүдийг дарж шалгав. Байхгүй persona, project, /u/test замууд HTTP 404 буцаав. Серверийн зориудын доголдол 500 хэвээр. Бодит төлбөр, өгөгдөл хадгалах, AI ажиллуулах, OAuth болон 10 секундын хэрэглэгчийн судалгаа хийгээгүй.

Анхны шалгуур

1. **Batch 1 · Үйлдлийн хариу.** Room-д clipboard амжилтыг хүлээж, алдаанд гараар сонгох код харуулах. Connector нээгдэхэд эхний талбарт фокус өгч харагдах хэсэгт оруулах. Mining-д waiting + paused баталгаатай хоосон бол цуцлахыг нуух. Шалгуур — reject үед Copied гарахгүй, 360 дээр Add болон preset дарахад талбар харагдана, paused ажилтай үед цуцлалт хэвээр.
2. **Batch 2 · Эхний алхам.** Settings-ийн хоёр мөрийг үйлдлээр нэрлэх, Saved-г шууд хэсэгт хүргэх, guest хонхонд Sign in холбоос нэмэх. Persona талбаруудыг 360 дээр босоо болгох. Шалгуур — Back зөв буцна, шинэ нэрээр хайлт ажиллана, хоёр хэмжээ дээр талбар ба товч бүтэн харагдана.
3. **Batch 3 · Assistant ба Creator.** Agent гарчгийн үйлдлүүдийг дараагийн мөрөнд буулгах, горим солих давхардлыг хасах. Эхний Gemini алхмыг тодруулах, нэмэлт provider-уудыг эвхэх. Шалгуур — шинэ хэрэглэгч 10 секундэд эхлэх үйлдлээ олно, хуучин provider, approval, key routing хэвээр.

Багц бүрт хоёр хэмжээний click-through, TypeScript, unit test, build давтана. Staging бүртгэлээр OAuth, dynamic SSR, төлбөрийн унших төлөв, populated feed/room, wizard үргэлжлэлийг шалгаж байж үлдсэн алдааг ангилна.
