import Link from 'next/link';
import {
  BookOpen,
  ArrowRight,
  Search,
  CheckCircle2,
  QrCode,
  Printer,
  MessageSquare,
  ShieldCheck,
  Undo2,
  RotateCcw,
  GitMerge,
  Pin,
  Lock,
  Globe,
  Type,
  Users,
  AlertTriangle,
} from 'lucide-react';
import { PrintGuideButton } from './print-guide-button';
import styles from './guide.module.css';

const QUICK_LINKS = [
  { href: '#workflow', label: '普查流程' },
  { href: '#start', label: '快速上手' },
  { href: '#members', label: '名單篩選' },
  { href: '#survey', label: '普查與還原' },
  { href: '#qr', label: 'QR 與審核' },
  { href: '#print', label: '列印教學' },
  { href: '#board', label: '留言與權限' },
];

export default function GuidePage() {
  return (
    <div className={styles.page}>
      <header className={styles.hero}>
        <div>
          <div className={styles.eyebrow}>
            <BookOpen size={16} aria-hidden="true" />
            圖文操作手冊
          </div>
          <h1 className={styles.title}>系統使用與普查操作說明</h1>
          <p className={styles.subtitle}>
            專為普查員、總幹事與管理人員編寫的圖解指南，電腦、平板、手機皆可隨時查閱，亦可直接列印成紙本手冊發放。
          </p>
        </div>
        <PrintGuideButton />
      </header>

      <nav className={styles.toc} aria-label="章節快速跳轉">
        {QUICK_LINKS.map((item) => (
          <a key={item.href} href={item.href} className={styles.tocChip}>
            {item.label}
          </a>
        ))}
      </nav>

      {/* 流程總覽 */}
      <section id="workflow" className={styles.section}>
        <h2 className={styles.sectionTitle}>一、普查工作 4 步驟總覽</h2>
        <div className={styles.workflow}>
          <div className={styles.flowStep}>
            <div className={styles.flowNum}>1</div>
            <strong>印出名單／標籤</strong>
            <span>套印 WL-9226 郵寄貼紙，或印大字版紙本訪查路線表。</span>
          </div>
          <ArrowRight className={styles.flowArrow} size={22} aria-hidden="true" />
          <div className={styles.flowStep}>
            <div className={styles.flowNum}>2</div>
            <strong>實地或掃碼普查</strong>
            <span>現場點按更新狀態，或請宗親掃描 QR Code 自行補填電話。</span>
          </div>
          <ArrowRight className={styles.flowArrow} size={22} aria-hidden="true" />
          <div className={styles.flowStep}>
            <div className={styles.flowNum}>3</div>
            <strong>審核合併回報</strong>
            <span>自動並排比對原名冊與同名候選，避免重複建檔。</span>
          </div>
          <ArrowRight className={styles.flowArrow} size={22} aria-hidden="true" />
          <div className={styles.flowStep}>
            <div className={styles.flowNum}>4</div>
            <strong>即時追蹤進度</strong>
            <span>首頁圓餅圖與各縣市進度表同步更新，留言板協調支援。</span>
          </div>
        </div>
      </section>

      {/* 快速上手 */}
      <section id="start" className={styles.section}>
        <h2 className={styles.sectionTitle}>二、快速上手：調整字體與導覽列</h2>
        <div className={styles.splitGrid}>
          <div className={styles.stepsCol}>
            <ol className={styles.stepList}>
              <li>
                <strong>右上角放大／縮小字體</strong>：預設為 <code>125%</code>（適合 40–60 歲閱讀），可隨時在 <code>100%～150%</code> 之間調整，系統會自動記住偏好。
              </li>
              <li>
                <strong>點按左上角主標題回首頁</strong>：無論在哪一頁，點擊主標／Logo 即可立刻回到總覽首頁。
              </li>
              <li>
                <strong>手機版操作</strong>：主要功能列固定在螢幕最下方（首頁／名單／新增／審核／管理），單手大拇指即可輕鬆點按。
              </li>
            </ol>
          </div>

          <div className={styles.mockupCard} aria-hidden="true">
            <div className={styles.mockupLabel}>畫面示意：字體大小調整器</div>
            <div className={styles.mockHeaderBar}>
              <div className={styles.mockBrand}>
                <span className={styles.mockBar} />
                <div>
                  <div className={styles.mockTitleText}>大宗祠主標題</div>
                  <div className={styles.mockSubText}>陳氏宗親普查系統</div>
                </div>
              </div>
              <div className={styles.mockFontCtrl}>
                <Type size={14} />
                <span className={styles.mockKey}>A-</span>
                <strong>125%</strong>
                <span className={styles.mockKey}>A+</span>
              </div>
            </div>
            <p className={styles.mockupCaption}>點擊 A+ 可再放大至 138% 或 150%，所有卡片與文字會自動排版不截斷。</p>
          </div>
        </div>
      </section>

      {/* 名單篩選 */}
      <section id="members" className={styles.section}>
        <h2 className={styles.sectionTitle}>三、查詢宗親名單與品質篩選</h2>
        <div className={styles.splitGrid}>
          <div className={styles.mockupCard} aria-hidden="true">
            <div className={styles.mockupLabel}>畫面示意：名單篩選列</div>
            <div className={styles.mockSearchBox}>
              <Search size={15} />
              搜尋姓名、聯絡人、郵遞區號、地址或電話...
            </div>
            <div className={styles.mockFilterRow}>
              <span className={styles.mockSelectPrimary}>我負責的縣市 ▾</span>
              <span className={styles.mockSelect}>全部狀態 ▾</span>
              <span className={styles.mockSelect}>完全重複筆數 ▾</span>
              <span className={styles.mockSelect}>同里門牌路線 ▾</span>
            </div>
            <div className={styles.mockRow}>
              <span><strong>陳大明</strong></span>
              <span>726 台南市學甲區示範里...</span>
              <span className={styles.mockPermOk}>可編修</span>
            </div>
            <div className={styles.mockRow}>
              <span><strong>陳美玲</strong></span>
              <span>106 台北市大安區範例路...</span>
              <span className={styles.mockPermRead}><Lock size={11} /> 僅檢視</span>
            </div>
          </div>

          <div className={styles.stepsCol}>
            <ol className={styles.stepList}>
              <li>
                <strong>預設顯示負責縣市</strong>：普查員與總幹事進入「名單」時，系統自動切到「<strong>我負責的縣市</strong>」，也可切換檢視其他縣市（標示「僅檢視」為唯讀）。
              </li>
              <li>
                <strong>聚落與品質篩選</strong>：可快速找出「核心幹部 / 窗口」、「疑似雙地址」、「完全重複筆數」、「已有二代聯絡人」與「已有備用地址」。
              </li>
              <li>
                <strong>排序方式</strong>：實地訪查建議選「<strong>同里門牌路線</strong>」，同一條街的住戶會排在一起最省腳力。
              </li>
            </ol>
            <Link href="/members" className={styles.inlineLink}>前往宗親名單頁 →</Link>
          </div>
        </div>
      </section>

      {/* 普查與還原 */}
      <section id="survey" className={styles.section}>
        <h2 className={styles.sectionTitle}>四、更新普查資料、二代聯絡人與「誤按還原」</h2>
        <div className={styles.splitGrid}>
          <div className={styles.stepsCol}>
            <ol className={styles.stepList}>
              <li>
                <strong>保留上一代、記錄二代聯絡人</strong>：原登記人若為長輩或已逝，可保留原姓名，另外填寫「二代／替代聯絡人」（姓名、關係、電話）與「備用地址」。
              </li>
              <li>
                <strong>點選普查狀態並儲存</strong>：完成聯繫後點選「地址正確／資料已更新／查無此人／地址有誤／已遷移／已故」，最後記得按最下方「<strong>儲存</strong>」。
              </li>
              <li>
                <strong>誤按不用緊張，雙層還原</strong>：
                存檔前誤按可點「<strong>恢復原狀態</strong>」；存檔後發現填錯，可點「<strong>重設為『待普查』</strong>」並按儲存，首頁進度數字也會自動回算。
              </li>
            </ol>
          </div>

          <div className={styles.mockupCard} aria-hidden="true">
            <div className={styles.mockupLabel}>畫面示意：普查狀態按鈕與還原列</div>
            <div className={styles.mockStatusGrid}>
              <span className={`${styles.mockStatusBtn} ${styles.sConfirmed}`}><CheckCircle2 size={14} /> 地址正確</span>
              <span className={`${styles.mockStatusBtn} ${styles.sUpdated}`}>資料已更新</span>
              <span className={`${styles.mockStatusBtn} ${styles.sNotFound}`}>查無此人</span>
              <span className={`${styles.mockStatusBtn} ${styles.sWrong}`}>地址有誤</span>
              <span className={`${styles.mockStatusBtn} ${styles.sMoved}`}>已遷移</span>
              <span className={`${styles.mockStatusBtn} ${styles.sDeceased}`}>已故</span>
            </div>
            <div className={styles.mockRestoreBar}>
              <span className={styles.mockRestoreBtn}><Undo2 size={13} /> 恢復原狀態（待普查）</span>
              <span className={styles.mockResetBtn}><RotateCcw size={13} /> 重設為「待普查」</span>
            </div>
          </div>
        </div>
      </section>

      {/* QR 與審核 */}
      <section id="qr" className={styles.section}>
        <h2 className={styles.sectionTitle}>五、自主回報 QR Code 與審核合併流程</h2>
        <div className={styles.splitGrid}>
          <div className={styles.mockupCard} aria-hidden="true">
            <div className={styles.mockupLabel}>畫面示意：審核時自動偵測重複候選</div>
            <div className={styles.mockCandAlert}>
              <div className={styles.mockCandTitle}>
                <AlertTriangle size={14} />
                偵測到名冊中有 1 筆同名紀錄，避免重複建檔：
              </div>
              <div className={styles.mockCandRow}>
                <div>
                  <strong>#001 陳大明</strong> <span className={styles.mockCityTag}>同縣市</span>
                  <div className={styles.mockSubText}>726 台南市學甲區示範路一段10號</div>
                </div>
                <span className={styles.mockMergeBtn}><GitMerge size={13} /> 合併更新至此筆</span>
              </div>
            </div>
            <div className={styles.mockDiffRow}>
              <div className={styles.mockDiffOld}><strong>原名冊：</strong>電話 —</div>
              <div className={styles.mockDiffNew}><strong>回報：</strong>0912-345-678</div>
            </div>
          </div>

          <div className={styles.stepsCol}>
            <ol className={styles.stepList}>
              <li>
                <strong><QrCode size={16} className={styles.inlineIcon} aria-hidden="true" /> 兩種 QR Code</strong>：
                宗親明細頁有「<strong>專屬連結／QR Code</strong>」（掃碼自動遮罩核對並精準配對）；審核頁右上方有「<strong>活動通用 QR Code</strong>」（可貼於簽到桌或傳 LINE 群組）。
              </li>
              <li>
                <strong>隱私安全</strong>：宗親填寫後不會直接覆蓋正式名冊，會先暫存在「審核」分頁，待主管或總幹事確認後才會寫入。
              </li>
              <li>
                <strong>防重複建檔</strong>：掃「通用 QR Code」的未配對回報，系統會自動比對同名與相同聯絡人，點「<strong>合併更新至此筆</strong>」即可把電話補回原資料。
              </li>
            </ol>
            <Link href="/submissions" className={styles.inlineLink}>前往自主回報審核 →</Link>
          </div>
        </div>
      </section>

      {/* 列印教學 */}
      <section id="print" className={styles.section}>
        <h2 className={styles.sectionTitle}>六、列印 WL-9226 郵寄標籤與紙本訪查表</h2>
        <div className={styles.splitGrid}>
          <div className={styles.stepsCol}>
            <ol className={styles.stepList}>
              <li>
                <strong>郵寄標籤預設規格</strong>：已內建文隆 <strong><code>WL-9226</code>（26 格 · 105×22.8mm）</strong> 郵差友善大字排版（不印 QR Code、自動去除重複區／里名）。
              </li>
              <li>
                <strong>瀏覽器列印必選設定</strong>：
                紙張選 <strong><code>A4</code></strong>、邊界選 <strong><code>無</code></strong>、縮放設 <strong><code>100%</code></strong>（取消符合紙張大小）、<strong>取消勾選「頁首與頁尾」</strong>。
              </li>
              <li>
                <strong>首次校正小技巧</strong>：勾選「<strong>印對位測試格線</strong>」先印 1 張在普通白紙上疊對光；若跑位可用「上下／左右微調（mm）」校正，撕剩半張也能設定「從第幾格開始印」。
              </li>
              <li>
                <strong>紙本訪查路線表</strong>：切換「紙本訪查路線表」可選「<strong>大字</strong>」或「<strong>特大字</strong>」，多頁列印時每頁頂端都會自動重複標題列。
              </li>
            </ol>
            <Link href="/print" className={styles.inlineLink}>前往列印專頁 →</Link>
          </div>

          <div className={styles.mockupCard} aria-hidden="true">
            <div className={styles.mockupLabel}>畫面示意：WL-9226（2 欄 × 13 列）</div>
            <div className={styles.mockLabelSheet}>
              <div className={styles.mockSticker}>
                <div className={styles.mockStickerAddr}><strong>726</strong> 台南市學甲區示範路一段10號</div>
                <div className={styles.mockStickerName}>陳大明 <span>宗親 台啟</span></div>
              </div>
              <div className={styles.mockSticker}>
                <div className={styles.mockStickerAddr}><strong>802</strong> 高雄市苓雅區港灣範例路66號</div>
                <div className={styles.mockStickerName}>陳文龍 <span>宗親 台啟</span></div>
              </div>
              <div className={styles.mockStickerEmpty}>跳過已用格（從第 3 格開始印）</div>
              <div className={styles.mockStickerEmpty}>空白對位格</div>
            </div>
            <div className={styles.mockPrintNote}>
              <Printer size={14} /> 正式列印時會自動隱藏格線，不會印出虛線。
            </div>
          </div>
        </div>
      </section>

      {/* 留言與權限 */}
      <section id="board" className={styles.section}>
        <h2 className={styles.sectionTitle}>七、留言白板與角色權限一覽表</h2>

        <div className={styles.boardPreview} aria-hidden="true">
          <div className={styles.boardSample}>
            <span className={styles.bPin}><Pin size={11} /> 置頂</span>
            <span className={styles.bPub}><Globe size={11} /> 公開</span>
            <span>公告事項／需要支援 — 所有登入人員皆可看到</span>
          </div>
          <div className={styles.boardSample}>
            <span className={styles.bPriv}><Lock size={11} /> 指定給 示範普查員甲</span>
            <span>私訊交辦 — 自動標示負責縣市，僅本人、指定對象與管理員可見</span>
          </div>
        </div>

        <p className={styles.noteText}>
          <MessageSquare size={16} className={styles.inlineIcon} aria-hidden="true" />
          首頁「留言白板」可選擇<strong>公開</strong>或<strong>指定對象</strong>（自動標示負責縣市）；主管可置頂公告，原作者／指定對象／主管皆可標記「已處理」。
        </p>

        <p className={styles.noteText}>
          <Users size={16} className={styles.inlineIcon} aria-hidden="true" />
          <strong>人員權限排序與樹狀編組：</strong>
          管理後台「帳號與區域」及「權限矩陣」依權限由高至低排列（系統管理員 → 管理員 → 董事長 → 編輯人員 → 普查總幹事 → 普查人員），並於各總幹事下方以樹狀縮排呈現帶領的普查人員；總幹事登入後於首頁「我的團隊與個人普查進度」即可一次查看本人與轄下成員進度。
        </p>

        <div className={styles.roleTableWrap}>
          <table className={styles.roleTable}>
            <thead>
              <tr>
                <th>角色名稱</th>
                <th>可檢視全國</th>
                <th>編修範圍</th>
                <th>列印／匯出</th>
                <th>審核回報</th>
                <th>管理人員</th>
                <th>標題與編修紀錄</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td><strong className={styles.roleHead}><ShieldCheck size={14} aria-hidden="true" /> 系統管理員</strong></td>
                <td>是</td>
                <td>全部縣市</td>
                <td>皆可</td>
                <td>是</td>
                <td>全部帳號</td>
                <td><strong>專屬可設定／瀏覽</strong></td>
              </tr>
              <tr>
                <td><strong>管理員</strong></td>
                <td>是</td>
                <td>全部縣市</td>
                <td>預設皆可*</td>
                <td>預設是*</td>
                <td>除系統管理員*</td>
                <td>僅見版本號</td>
              </tr>
              <tr>
                <td><strong>董事長／編輯</strong></td>
                <td>是</td>
                <td>全部縣市</td>
                <td>依角色預設*</td>
                <td>是</td>
                <td>無</td>
                <td>僅見版本號</td>
              </tr>
              <tr>
                <td><strong>普查總幹事</strong></td>
                <td>是</td>
                <td>指派縣市</td>
                <td>皆可</td>
                <td>負責區</td>
                <td>轄下普查員</td>
                <td>僅見版本號</td>
              </tr>
              <tr>
                <td><strong>普查人員</strong></td>
                <td>是</td>
                <td>繼承＋額外縣市</td>
                <td>可列印名單</td>
                <td>預設否*</td>
                <td>無</td>
                <td>僅見版本號</td>
              </tr>
              <tr>
                <td><strong className={styles.roleHead}><Users size={14} aria-hidden="true" /> 體驗／練習訪客</strong></td>
                <td>僅模擬假資料</td>
                <td>本機沙盒自由練習</td>
                <td>可預覽／列印模擬資料</td>
                <td>無</td>
                <td>無</td>
                <td>僅見版本號（可由系統管理員開關）</td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className={styles.tableFootnote}>
          * 標示星號的項目可由系統管理員於「管理 → 權限矩陣」依實際需求彈性開啟或關閉。
        </p>
      </section>
    </div>
  );
}
