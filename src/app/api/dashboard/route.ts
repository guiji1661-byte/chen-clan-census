import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db/client';
import {
  withAuth,
  hasGlobalEditAccess,
  getEffectiveEditableAssignments,
} from '@/lib/auth/middleware';
import { getDemoDashboardData, isDemoUser } from '@/lib/demo-data';

// GET /api/dashboard — 儀表板統計數據（全部登入角色皆可看全國統計，並提供本人可編修範圍）
export const GET = withAuth(async (_request: NextRequest, session) => {
  try {
    if (isDemoUser(session.user)) {
      const demo = getDemoDashboardData();
      return NextResponse.json({
        totalMembers: demo.totalMembers,
        byStatus: demo.byStatus,
        byCity: demo.byCity,
        recentActivity: demo.recentActivity,
        editableAssignments: [],
        isDemo: true,
      });
    }
    const { role } = session.user;

    // 總人數（全國）
    const totalMembers = await prisma.member.count();

    // 各狀態計數
    const statusCounts = await prisma.member.groupBy({
      by: ['surveyStatus'],
      _count: { _all: true },
    });

    const byStatus: Record<string, number> = {};
    for (const s of statusCounts) {
      byStatus[s.surveyStatus] = s._count._all;
    }

    // 依縣市統計
    const cityCounts = await prisma.member.groupBy({
      by: ['city'],
      _count: { _all: true },
    });

    // 已普查的（非 PENDING）依縣市統計
    const cityCompletedCounts = await prisma.member.groupBy({
      by: ['city'],
      where: {
        surveyStatus: { not: 'PENDING' },
      },
      _count: { _all: true },
    });

    const completedMap: Record<string, number> = {};
    for (const c of cityCompletedCounts) {
      completedMap[c.city] = c._count._all;
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const byCity = cityCounts.map((c: any) => ({
      city: c.city,
      total: c._count._all,
      surveyed: completedMap[c.city] || 0,
    }));

    // 最近普查活動（最近 10 筆）
    const recentActivity = await prisma.member.findMany({
      where: {
        surveyedAt: { not: null },
      },
      orderBy: { surveyedAt: 'desc' },
      take: 10,
      select: {
        id: true,
        name: true,
        city: true,
        district: true,
        surveyStatus: true,
        surveyedAt: true,
        surveyedBy: {
          select: { id: true, displayName: true },
        },
      },
    });

    const editableAssignments = getEffectiveEditableAssignments(session.user);

    const result: Record<string, unknown> = {
      totalMembers,
      byStatus,
      byCity,
      recentActivity,
      editableAssignments,
    };

    if (hasGlobalEditAccess(role)) {
      const assignedUsers = await prisma.userAssignment.findMany({
        include: {
          user: {
            select: {
              id: true,
              displayName: true,
              role: true,
              status: true,
            },
          },
        },
        orderBy: [{ city: 'asc' }, { district: 'asc' }],
      });
      result.assignedUsers = assignedUsers;
    }

    if (role === 'VOLUNTEER') {
      const areaWhere = editableAssignments.length > 0
        ? {
            OR: editableAssignments.map((a) =>
              a.district ? { city: a.city, district: a.district } : { city: a.city }
            ),
          }
        : null;

      const myTotal = areaWhere ? await prisma.member.count({ where: areaWhere }) : 0;
      const mySurveyed = areaWhere
        ? await prisma.member.count({
            where: {
              ...areaWhere,
              surveyedById: session.user.id,
            },
          })
        : 0;
      result.myProgress = { total: myTotal, surveyed: mySurveyed };
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error('Dashboard GET error:', error);
    return NextResponse.json({ error: '伺服器錯誤' }, { status: 500 });
  }
});
