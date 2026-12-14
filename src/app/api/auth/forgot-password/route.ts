import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { randomBytes } from 'crypto';
import { sendPasswordResetEmail } from '@/lib/email';

// Request password reset
export async function POST(request: NextRequest) {
  console.log('Password reset request received');

  try {
    const body = await request.json();
    const { email } = body;

    if (!email) {
      return NextResponse.json({ error: 'Email is required' }, { status: 400 });
    }

    console.log('Looking for user:', email.toLowerCase());

    const user = await db.user.findUnique({
      where: { email: email.toLowerCase() },
    });

    // Check if user exists - return error message instead of sending email
    if (!user) {
      console.log('User not found:', email.toLowerCase());
      return NextResponse.json({
        error: 'No account found with this email address. Please check your email or create a new account.'
      }, { status: 400 });
    }

    console.log('User found:', user.email);

    // Check if user is blocked
    if (user.blocked) {
      console.log('User is blocked');
      return NextResponse.json({
        error: 'This account has been blocked. Please contact support.'
      }, { status: 400 });
    }

    // Delete any existing reset tokens for this user
    await db.passwordResetToken.deleteMany({
      where: { userId: user.id },
    });

    // Create new reset token
    const token = randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour

    await db.passwordResetToken.create({
      data: {
        userId: user.id,
        token,
        expiresAt,
      },
    });

    console.log('Reset token created:', token.substring(0, 10) + '...');

    // Construct reset URL - use request headers to get actual host
    const host = request.headers.get('host') || 'jazel-golf-score-card.vercel.app';
    const protocol = request.headers.get('x-forwarded-proto') || 'https';
    const appUrl = process.env.NEXT_PUBLIC_APP_URL || `${protocol}://${host}`;
    const resetUrl = `${appUrl}/reset-password?token=${token}`;

    console.log('App URL:', appUrl);
    console.log('BREVO_API_KEY set:', !!process.env.BREVO_API_KEY);
    console.log('EMAIL_FROM:', process.env.EMAIL_FROM || 'not set');

    // Send the password reset email
    const emailResult = await sendPasswordResetEmail({
      to: user.email,
      resetUrl,
      userName: user.name || undefined,
    });

    console.log('Email result:', emailResult);

    const successMessage = `A password reset link has been sent to ${user.email}. Please check your inbox and follow the instructions to reset your password. The link will expire in 1 hour.`;

    if (!emailResult.success) {
      console.error('Failed to send password reset email:', emailResult.error);

      // Do not leave a valid reset token behind when its email was never sent.
      try {
        await db.passwordResetToken.deleteMany({
          where: { userId: user.id, token },
        });
      } catch (cleanupError) {
        console.error('Failed to delete unused reset token:', cleanupError);
      }

      // Report the failure so the UI does not claim an email was sent.
      return NextResponse.json({
        error: 'Unable to send the reset email right now. Please try again later.'
      }, { status: 502 });
    }

    console.log(`Password reset email sent to ${user.email}`);

    return NextResponse.json({
      success: true,
      message: successMessage,
    });
  } catch (error) {
    console.error('Password reset request error:', error);
    return NextResponse.json({ error: 'Failed to process request' }, { status: 500 });
  }
}
