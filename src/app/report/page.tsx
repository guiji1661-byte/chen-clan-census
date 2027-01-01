'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, ShieldCheck, Send, AlertCircle } from 'lucide-react';
import styles from './page.module.css';

const CITIES = [
  '基隆市', '台北市', '新北市', '桃園市', '新竹市', '新竹縣',
  '苗栗縣', '台中市', '彰化縣', '南投縣', '雲林縣', '嘉義市',
  '嘉義縣', '台南市', '高雄市', '屏東縣', '宜蘭縣', '花蓮縣',
  '台東縣', '澎湖縣', '金門縣', '連江縣',
];

const MATCHED_STATUSES = [
  { value: 'CONFIRMED', label: '地址正確，補充電話／聯絡人' },
  { value: 'UPDATED', label: '地址或資料有變動，我來更新' },
  { value: 'MOVED', label: '已搬家／遷移' },
  { value: 'DECEASED', label: '原登記人已逝（由家屬代回報）' },
] as const;

const RELATION_SUGGESTIONS = ['長子', '次子', '長女', '女兒', '配偶', '媳婦', '孫子', '晚輩代表'];

interface MatchedInfo {
  matched: boolean;
  code: string;
  maskedName: string;
  city: string;
  district: string | null;
  maskedAddress: string;
  hasPhone: boolean;
  hasContact: boolean;
}

function ReportFormContent() {
  const searchParams = useSearchParams();
  const codeParam = (searchParams.get('code') || '').trim().toLowerCase();

  const [checkingCode, setCheckingCode] = useState(Boolean(codeParam));
  const [matchedInfo, setMatchedInfo] = useState<MatchedInfo | null>(null);
  const [codeError, setCodeError] = useState('');

  const [submittedName, setSubmittedName] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [altAddressLabel, setAltAddressLabel] = useState('');
  const [altAddress, setAltAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactRelation, setContactRelation] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [surveyStatus, setSurveyStatus] = useState('CONFIRMED');
  const [note, setNote] = useState('');
  const [website, setWebsite] = useState(''); // honeypot

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (!codeParam) {
      setSurveyStatus('NEW');
      setCheckingCode(false);
      return;
    }

    let cancelled = false;
    setCheckingCode(true);
    setCodeError('');

    fetch(`/api/public/report?code=${encodeURIComponent(codeParam)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || '無法驗證專屬代碼');
        return data as MatchedInfo;
      })
      .then((data) => {
        if (cancelled) return;
        if (data.matched) {
          setMatchedInfo(data);
          setCity(data.city || '');
          setDistrict(data.district || '');
          setSurveyStatus('CONFIRMED');
        }
      })
      .catch((err) => {
        if (cancelled) return;
        setCodeError(err instanceof Error ? err.message : '代碼無效');
        setSurveyStatus('NEW');
      })
      .finally(() => {
        if (!cancelled) setCheckingCode(false);
      });

    return () => {
      cancelled = true;
    };
  }, [codeParam]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!matchedInfo && !submittedName.trim()) {
      setError('請填寫宗親姓名');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/public/report', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          reportCode: matchedInfo?.code || undefined,
          submittedName: submittedName.trim() || undefined,
          city: city.trim() || undefined,
          district: district.trim() || undefined,
          newAddress: newAddress.trim() || undefined,
          altAddressLabel: altAddressLabel.trim() || undefined,
          altAddress: altAddress.trim() || undefined,
          phone: phone.trim() || undefined,
          contactName: contactName.trim() || undefined,
          contactRelation: contactRelation.trim() || undefined,
          contactPhone: contactPhone.trim() || undefined,
          surveyStatus,
          note: note.trim() || undefined,
          website: website || undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || '送出失敗，請稍後再試');
      }

      setSubmitted(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : '送出失敗，請稍後再試');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div className={styles.wrapper}>
        <div className={styles.card}>
          <div className={styles.successBox}>
            <CheckCircle2 size={56} className={styles.successIcon} aria-hidden="true" />
            <h1 className={styles.successTitle}>感謝您的回報！</h1>
            <p className={styles.successText}>
              我們已收到您的聯繫資料，將由宗親會人員核對確認後更新名冊。
              您的個人資料僅供宗親聯繫與族務通知使用，不會對外公開。
            </p>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => {
                setSubmitted(false);
                setNote('');
              }}
            >
              返回再填寫一筆
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.wrapper}>
      <header className={styles.hero}>
        <h1 className={styles.heroTitle}>陳氏宗親聯繫資料回報</h1>
        <p className={styles.heroSubtitle}>
          為方便宗親會聯繫與族務通知，請花一分鐘確認或補充您的最新聯繫方式。
        </p>
      </header>

      <div className={styles.card}>
        <div className={styles.privacyBanner}>
          <ShieldCheck size={20} aria-hidden="true" />
          <span>資料僅供宗親會內部聯繫審核，不會對外公開顯示。</span>
        </div>

        {checkingCode && <p className={styles.infoMsg}>正在驗證專屬回報代碼...</p>}

        {codeError && (
          <div className={styles.warnBanner} role="alert">
            <AlertCircle size={18} aria-hidden="true" />
            <span>{codeError}</span>
          </div>
        )}

        {matchedInfo && (
          <div className={styles.matchBox}>
            <div className={styles.matchLabel}>專屬代碼已核對</div>
            <div className={styles.matchRow}>
              <strong>原登記人：</strong>{matchedInfo.maskedName}
            </div>
            <div className={styles.matchRow}>
              <strong>原登記地區：</strong>{matchedInfo.maskedAddress}
            </div>
            <div className={styles.matchHint}>
              為保護隱私，僅顯示遮罩後資料；確認無誤後即可直接補充下方資訊。
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className={styles.form}>
          {matchedInfo ? (
            <fieldset className={styles.fieldset}>
              <legend className={styles.legend}>請選擇目前狀況</legend>
              <div className={styles.radioGrid}>
                {MATCHED_STATUSES.map((opt) => (
                  <label
                    key={opt.value}
                    className={
                      surveyStatus === opt.value
                        ? styles.radioCardActive
                        : styles.radioCard
                    }
                  >
                    <input
                      type="radio"
                      name="surveyStatus"
                      value={opt.value}
                      checked={surveyStatus === opt.value}
                      onChange={() => setSurveyStatus(opt.value)}
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          ) : (
            <div className={styles.field}>
              <label className={styles.label} htmlFor="rep-name">
                宗親姓名（或原登記長輩姓名） <span className={styles.required}>*</span>
              </label>
              <input
                id="rep-name"
                type="text"
                className={styles.input}
                value={submittedName}
                onChange={(e) => setSubmittedName(e.target.value)}
                placeholder="請輸入姓名"
                required
              />
            </div>
          )}

          <div className={styles.sectionDivider}>聯繫電話</div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="rep-phone">
              本人手機／市話
            </label>
            <input
              id="rep-phone"
              type="tel"
              className={styles.input}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="例如 0912-345-678"
            />
          </div>

          <div className={styles.sectionDivider}>二代／家屬聯絡人（選填）</div>
          <p className={styles.hint}>
            若原登記人為長輩或已逝，歡迎改留子女或實際聯繫人的姓名與電話。
          </p>
          <div className={styles.grid2}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="rep-cname">聯絡人姓名</label>
              <input
                id="rep-cname"
                type="text"
                className={styles.input}
                value={contactName}
                onChange={(e) => setContactName(e.target.value)}
                placeholder="例如 陳俊銘"
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="rep-crel">關係</label>
              <input
                id="rep-crel"
                type="text"
                list="rep-rel-list"
                className={styles.input}
                value={contactRelation}
                onChange={(e) => setContactRelation(e.target.value)}
                placeholder="例如 長子、女兒"
              />
              <datalist id="rep-rel-list">
                {RELATION_SUGGESTIONS.map((rel) => (
                  <option key={rel} value={rel} />
                ))}
              </datalist>
            </div>
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="rep-cphone">聯絡人電話</label>
            <input
              id="rep-cphone"
              type="tel"
              className={styles.input}
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="例如 0912-345-678"
            />
          </div>

          <div className={styles.sectionDivider}>
            {matchedInfo ? '若地址有變動或想補充備用地址，請填寫' : '通訊地址'}
          </div>
          <div className={styles.grid2}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="rep-city">縣市</label>
              <select
                id="rep-city"
                className={styles.input}
                value={city}
                onChange={(e) => setCity(e.target.value)}
              >
                <option value="">{matchedInfo ? '同原縣市' : '請選擇縣市'}</option>
                {CITIES.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
            </div>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="rep-district">區／鎮／鄉／市</label>
              <input
                id="rep-district"
                type="text"
                className={styles.input}
                value={district}
                onChange={(e) => setDistrict(e.target.value)}
                placeholder="例如 學甲區"
              />
            </div>
          </div>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="rep-addr">
              {matchedInfo ? '新地址／修正地址（無變動可免填）' : '詳細地址'}
            </label>
            <input
              id="rep-addr"
              type="text"
              className={styles.input}
              value={newAddress}
              onChange={(e) => setNewAddress(e.target.value)}
              placeholder="請輸入路名、巷弄、門牌號碼"
            />
          </div>
          <div className={styles.grid2}>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="rep-alt-label">備用地址類型（選填）</label>
              <input
                id="rep-alt-label"
                type="text"
                className={styles.input}
                value={altAddressLabel}
                onChange={(e) => setAltAddressLabel(e.target.value)}
                placeholder="例如 現居地址、通訊地址"
              />
            </div>
            <div className={styles.field}>
              <label className={styles.label} htmlFor="rep-alt-addr">備用／第二地址（選填）</label>
              <input
                id="rep-alt-addr"
                type="text"
                className={styles.input}
                value={altAddress}
                onChange={(e) => setAltAddress(e.target.value)}
                placeholder="若有第二處聯繫地址請填此"
              />
            </div>
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="rep-note">其他說明或備註（選填）</label>
            <textarea
              id="rep-note"
              className={styles.textarea}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="例如：平日白天方便聯繫、建議改寄給長子等"
            />
          </div>

          {error && (
            <p className={styles.errorMsg} role="alert">{error}</p>
          )}

          {/* 隱藏防爬蟲欄位 */}
        <div
          aria-hidden="true"
          style={{ position: 'absolute', left: '-9999px', width: 1, height: 1, overflow: 'hidden' }}
        >
          <label htmlFor="report-website">Website</label>
          <input
            id="report-website"
            name="website"
            type="text"
            tabIndex={-1}
            autoComplete="off"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
        </div>

        <button type="submit" className={styles.submitBtn} disabled={submitting}>
            <Send size={20} aria-hidden="true" />
            {submitting ? '送出中...' : '送出回報資料'}
          </button>
        </form>
      </div>

      <footer className={styles.footer}>
        宗親普查聯繫系統 · 自主回報專頁
      </footer>
    </div>
  );
}

export default function PublicReportPage() {
  return (
    <Suspense fallback={<div className={styles.wrapper}><p className={styles.infoMsg}>載入表單中...</p></div>}>
      <ReportFormContent />
    </Suspense>
  );
}
