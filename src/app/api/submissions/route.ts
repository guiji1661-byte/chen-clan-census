import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { withPermission, canEditMember, hasGlobalEditAccess } from '@/lib/auth/middleware';

// GET /api/submissions — 取得自主回報待審核佇列（含未配對回報自動比對候選舊紀錄）
export const GET = withPermission('reviewSubmissions', async (request: NextRequest, session) => {
  try {
    const { searchParams } = new URL(request.url);
    const statusParam = (searchParams.get('status') || 'PENDING').toUpperCase();
    const validStatuses = ['PENDING', 'APPROVED', 'REJECTED'];

    const where =
      statusParam === 'ALL'
        ? {}
        : {
            status: (validStatuses.includes(statusParam) ? statusParam : 'PENDING') as
              | 'PENDING'
              | 'APPROVED'
              | 'REJECTED',
          };

    const [rows, pendingCount, approvedCount, rejectedCount] = await Promise.all([
      prisma.selfReportSubmission.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }],
        take: 200,
        include: {
          member: {
            select: {
              id: true,
              serialNumber: true,
              name: true,
              postalCode: true,
              city: true,
              district: true,
              village: true,
              address: true,
              fullAddress: true,
              altAddressLabel: true,
              altAddress: true,
              phone: true,
              contactName: true,
              contactRelation: true,
              contactPhone: true,
              surveyStatus: true,
              surveyNote: true,
              reportCode: true,
            },
          },
          reviewedBy: {
            select: { id: true, displayName: true },
          },
        },
      }),
      prisma.selfReportSubmission.count({ where: { status: 'PENDING' } }),
      prisma.selfReportSubmission.count({ where: { status: 'APPROVED' } }),
      prisma.selfReportSubmission.count({ where: { status: 'REJECTED' } }),
    ]);

    // 針對未配對且待審核的回報，批次查詢同名／相同聯絡人的候選舊紀錄（避免 N+1）
    const unmatchedNames = [
      ...new Set(
        rows
          .filter((r) => !r.member && r.status === 'PENDING' && r.submittedName.trim())
          .map((r) => r.submittedName.trim())
      ),
    ];

    const candidatePool =
      unmatchedNames.length > 0
        ? await prisma.member.findMany({
            where: {
              OR: [
                { name: { in: unmatchedNames } },
                { contactName: { in: unmatchedNames } },
              ],
            },
            select: {
              id: true,
              serialNumber: true,
              name: true,
              city: true,
              district: true,
              village: true,
              fullAddress: true,
              phone: true,
              contactName: true,
              contactRelation: true,
              contactPhone: true,
              surveyStatus: true,
            },
          })
        : [];

    const isGlobal = hasGlobalEditAccess(session.user.role);

    const submissions = rows.map((sub) => {
      let canReview = isGlobal;
      if (!canReview) {
        if (sub.member) {
          canReview = canEditMember(session.user, sub.member);
        } else if (sub.city) {
          canReview = canEditMember(session.user, { city: sub.city, district: sub.district });
        } else {
          canReview = true;
        }
      }

      const trimmedName = sub.submittedName.trim();
      const candidates =
        !sub.member && sub.status === 'PENDING' && trimmedName
          ? candidatePool
              .filter((c) => c.name === trimmedName || c.contactName === trimmedName)
              .sort((a, b) => {
                const aCity = sub.city && a.city === sub.city ? 0 : 1;
                const bCity = sub.city && b.city === sub.city ? 0 : 1;
                if (aCity !== bCity) return aCity - bCity;
                const aExact = a.name === trimmedName ? 0 : 1;
                const bExact = b.name === trimmedName ? 0 : 1;
                return aExact - bExact;
              })
              .slice(0, 5)
              .map((c) => ({
                ...c,
                sameCity: Boolean(sub.city && c.city === sub.city),
                canMerge: isGlobal || canEditMember(session.user, c),
              }))
          : [];

      return { ...sub, canReview, candidates };
    });

    return NextResponse.json({
      submissions,
      counts: {
        PENDING: pendingCount,
        APPROVED: approvedCount,
        REJECTED: rejectedCount,
      },
    });
  } catch (error) {
    console.error('Submissions GET error:', error);
    return NextResponse.json({ error: '伺服器錯誤' }, { status: 500 });
  }
});
