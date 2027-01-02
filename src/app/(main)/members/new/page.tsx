'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { ArrowLeft, Save } from 'lucide-react';
import { createSandboxMember } from '@/lib/demo-sandbox';
import styles from './page.module.css';

const ALL_CITIES = [
  '基隆市', '台北市', '新北市', '桃園市', '新竹市', '新竹縣',
  '苗栗縣', '台中市', '彰化縣', '南投縣', '雲林縣', '嘉義市',
  '嘉義縣', '台南市', '高雄市', '屏東縣', '宜蘭縣', '花蓮縣',
  '台東縣', '澎湖縣', '金門縣', '連江縣',
];

export default function NewMemberPage() {
  const router = useRouter();

  const [allowedCities, setAllowedCities] = useState<string[]>(ALL_CITIES);
  const [restricted, setRestricted] = useState(false);
  const [isDemo, setIsDemo] = useState(false);

  const [name, setName] = useState('');
  const [postalCode, setPostalCode] = useState('');
  const [city, setCity] = useState('');
  const [district, setDistrict] = useState('');
  const [village, setVillage] = useState('');
  const [address, setAddress] = useState('');
  const [altAddressLabel, setAltAddressLabel] = useState('');
  const [altAddress, setAltAddress] = useState('');
  const [phone, setPhone] = useState('');
  const [contactName, setContactName] = useState('');
  const [contactRelation, setContactRelation] = useState('');
  const [contactPhone, setContactPhone] = useState('');
  const [note, setNote] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/me')
      .then((r) => r.json())
      .then((data: {
        user?: {
          username?: string;
          hasGlobalEdit?: boolean;
          editableAssignments?: { city: string; district: string | null }[];
        };
      }) => {
        if (data.user?.username === 'demo') {
          setIsDemo(true);
          setRestricted(false);
          setAllowedCities(ALL_CITIES);
          return;
        }
        if (data.user && !data.user.hasGlobalEdit) {
          const cities = [...new Set((data.user.editableAssignments || []).map((a) => a.city))];
          setRestricted(true);
          setAllowedCities(cities);
          if (cities.length === 1) setCity(cities[0]);
        }
      })
      .catch(() => {});
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!name.trim()) { setError('請輸入姓名'); return; }
    if (!city) { setError('請選擇縣市'); return; }
    if (!address.trim()) { setError('請輸入地址'); return; }

    setSubmitting(true);

    if (isDemo) {
      createSandboxMember({
        name: name.trim(),
        postalCode: postalCode.trim() || null,
        city,
        district: district.trim() || null,
        village: village.trim() || null,
        address: address.trim(),
        altAddressLabel: altAddressLabel.trim() || null,
        altAddress: altAddress.trim() || null,
        phone: phone.trim() || null,
        contactName: contactName.trim() || null,
        contactRelation: contactRelation.trim() || null,
        contactPhone: contactPhone.trim() || null,
        note: note.trim() || null,
      });
      router.push('/members');
      return;
    }

    try {
      const res = await fetch('/api/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          postalCode: postalCode.trim() || null,
          city,
          district: district.trim() || null,
          village: village.trim() || null,
          address: address.trim(),
          altAddressLabel: altAddressLabel.trim() || null,
          altAddress: altAddress.trim() || null,
          phone: phone.trim() || null,
          contactName: contactName.trim() || null,
          contactRelation: contactRelation.trim() || null,
          contactPhone: contactPhone.trim() || null,
          note: note.trim() || null,
          surveyStatus: 'NEW',
        }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || '新增失敗');
      }

      router.push('/members');
    } catch (err) {
      setError(err instanceof Error ? err.message : '新增失敗');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className={styles.page}>
      <Link href="/members" className={styles.backLink}>
        <ArrowLeft size={18} aria-hidden="true" /> 返回名單
      </Link>

      <h1 className={styles.pageTitle}>新增宗親{isDemo ? '（練習沙盒）' : ''}</h1>

      {restricted && allowedCities.length === 0 && (
        <p className={styles.errorMsg} role="alert">
          您目前尚未被分配任何可編修縣市，無法新增宗親資料。請聯繫普查總幹事或系統管理員。
        </p>
      )}

      <form className={styles.form} onSubmit={handleSubmit}>
        <div className={styles.fieldGroup}>
          <div className={styles.field}>
            <label className={styles.fieldLabel}>
              姓名 <span className={styles.required}>*</span>
            </label>
            <input
              type="text"
              className={styles.fieldInput}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="宗親姓名"
              required
            />
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel}>郵遞區號</label>
            <input
              type="text"
              className={styles.fieldInput}
              value={postalCode}
              onChange={(e) => setPostalCode(e.target.value)}
              placeholder="例如 100"
              maxLength={6}
            />
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel}>
              縣市 <span className={styles.required}>*</span>
            </label>
            <select
              className={styles.fieldSelect}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              required
              disabled={restricted && allowedCities.length === 0}
            >
              <option value="">請選擇縣市</option>
              {allowedCities.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel}>區域</label>
            <input
              type="text"
              className={styles.fieldInput}
              value={district}
              onChange={(e) => setDistrict(e.target.value)}
              placeholder="例如 中正區"
            />
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel}>里</label>
            <input
              type="text"
              className={styles.fieldInput}
              value={village}
              onChange={(e) => setVillage(e.target.value)}
              placeholder="例如 永昌里"
            />
          </div>

          <div className={`${styles.field} ${styles.fieldFull}`}>
            <label className={styles.fieldLabel}>
              地址 <span className={styles.required}>*</span>
            </label>
            <input
              type="text"
              className={styles.fieldInput}
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="詳細地址"
              required
            />
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel}>備用地址類型</label>
            <input
              type="text"
              list="new-address-label-suggestions"
              className={styles.fieldInput}
              value={altAddressLabel}
              onChange={(e) => setAltAddressLabel(e.target.value)}
              placeholder="選填，例如 通訊地址、老家舊址"
            />
            <datalist id="new-address-label-suggestions">
              {['通訊地址', '現居地址', '老家舊址', '二代地址', '戶籍地址', '公司地址'].map((label) => (
                <option key={label} value={label} />
              ))}
            </datalist>
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel}>備用／第二地址</label>
            <input
              type="text"
              className={styles.fieldInput}
              value={altAddress}
              onChange={(e) => setAltAddress(e.target.value)}
              placeholder="選填，若有第二組地址可填寫"
            />
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel}>電話</label>
            <input
              type="tel"
              className={styles.fieldInput}
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="電話號碼"
            />
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel}>二代／聯絡人姓名</label>
            <input
              type="text"
              className={styles.fieldInput}
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="選填，例如 陳俊銘"
            />
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel}>與原登記人關係</label>
            <input
              type="text"
              list="new-relation-suggestions"
              className={styles.fieldInput}
              value={contactRelation}
              onChange={(e) => setContactRelation(e.target.value)}
              placeholder="選填，例如 長子、女兒"
            />
            <datalist id="new-relation-suggestions">
              {['長子', '次子', '三子', '長女', '次女', '女兒', '配偶', '媳婦', '孫子', '孫女', '兄弟', '姊妹', '晚輩代表'].map((rel) => (
                <option key={rel} value={rel} />
              ))}
            </datalist>
          </div>

          <div className={styles.field}>
            <label className={styles.fieldLabel}>聯絡人電話</label>
            <input
              type="tel"
              className={styles.fieldInput}
              value={contactPhone}
              onChange={(e) => setContactPhone(e.target.value)}
              placeholder="選填，例如 0912-345-678"
            />
          </div>

          <div className={`${styles.field} ${styles.fieldFull}`}>
            <label className={styles.fieldLabel}>備註</label>
            <textarea
              className={styles.fieldTextarea}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="備註..."
            />
          </div>
        </div>

        {error && <p className={styles.errorMsg} role="alert">{error}</p>}

        <button
          type="submit"
          className={styles.submitBtn}
          disabled={submitting || (restricted && allowedCities.length === 0)}
        >
          <Save size={20} aria-hidden="true" />
          {submitting ? '儲存中...' : '儲存'}
        </button>
      </form>
    </div>
  );
}
