// src/app/api/products/families/route.ts
// Lista as famílias existentes (admin) — alimenta o autocompletar do campo
// "Nome da Família" no ProductForm, para que variantes novas entrem na
// família certa em vez de criar uma quase igual ("deck-mad-wax-v").
import { NextResponse } from 'next/server';
import connectDB from '@/lib/db/connect';
import Product from '@/lib/models/Product';
import { requireAdminGuard } from '@/lib/auth/guards';

export async function GET() {
  const guard = await requireAdminGuard();
  if (guard.response) return guard.response;

  try {
    await connectDB();
    const families = await Product.aggregate<{
      _id: string;
      count: number;
      sample: string;
      colors: string[];
    }>([
      { $match: { productFamily: { $nin: ['', null] } } },
      {
        $group: {
          _id: '$productFamily',
          count: { $sum: 1 },
          sample: { $first: '$name' },
          colors: { $addToSet: '$color' },
        },
      },
      { $sort: { _id: 1 } },
    ]);

    return NextResponse.json({
      success: true,
      families: families.map(f => ({
        slug: f._id,
        count: f.count,
        sample: f.sample,
        colors: f.colors.filter(Boolean),
      })),
    });
  } catch (error) {
    console.error('GET families error:', error);
    return NextResponse.json(
      { success: false, error: 'Erro ao listar famílias' },
      { status: 500 },
    );
  }
}
