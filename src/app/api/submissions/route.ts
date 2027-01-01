import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import { withPermission, canEditMember, hasGlobalEditAccess } from '@/lib/auth/middleware';

// GET /api/submissions — 取得自主回報待審核佇列
export const GET = withPermission('reviewSubmissions', async (request: NextRequest, session) => {
  try {
    const { searchParams } = new URL(request.url);
    const statusParam = (searchParams.get('status') || 'PENDING').toUpperCase();
    const validStatuses = ['PENDING', 'APPROVED', 'REJECTED'];

    const where =
      statusParam === 'ALL'
        ? {}
        : { status: (validStatuses.includes(statusParam) ? statusParam : 'PENDING') as 'PENDING' | 'APPROVED' | 'REJECTED' };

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
      return { ...sub, canReview };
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
