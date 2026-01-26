import passport from 'passport';
import { Strategy as LocalStrategy } from 'passport-local';
import { Strategy as JwtStrategy, ExtractJwt } from 'passport-jwt';
import { Strategy as GitHubStrategy } from 'passport-github2';
import { Strategy as GoogleStrategy } from 'passport-google-oauth20';
import bcrypt from 'bcryptjs';
import { prisma } from './database.js';
import { config } from './env.js';

// Local Strategy (email/password)
passport.use(
  new LocalStrategy(
    {
      usernameField: 'email',
      passwordField: 'password',
    },
    async (email, password, done) => {
      try {
        const user = await prisma.user.findUnique({ where: { email } });
        
        if (!user || !user.password) {
          return done(null, false, { message: '邮箱或密码错误' });
        }
        
        const isMatch = await bcrypt.compare(password, user.password);
        
        if (!isMatch) {
          return done(null, false, { message: '邮箱或密码错误' });
        }
        
        return done(null, user);
      } catch (error) {
        return done(error);
      }
    }
  )
);

// JWT Strategy
passport.use(
  new JwtStrategy(
    {
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      secretOrKey: config.jwt.secret,
    },
    async (payload, done) => {
      try {
        const user = await prisma.user.findUnique({
          where: { id: payload.sub },
        });
        
        if (!user) {
          return done(null, false);
        }
        
        return done(null, user);
      } catch (error) {
        return done(error, false);
      }
    }
  )
);

// GitHub OAuth Strategy
if (config.github.clientId && config.github.clientSecret) {
  passport.use(
    new GitHubStrategy(
      {
        clientID: config.github.clientId,
        clientSecret: config.github.clientSecret,
        callbackURL: config.github.callbackUrl,
        scope: ['user:email'],
      },
      async (
        _accessToken: string,
        _refreshToken: string,
        profile: { id: string; displayName?: string; username?: string; emails?: Array<{ value: string }> | null; photos?: Array<{ value: string }> },
        done: (error: Error | null, user?: Express.User | false) => void
      ) => {
        try {
          // Find or create user
          let user = await prisma.user.findUnique({
            where: { githubId: profile.id },
          });
          
          if (!user) {
            // Try to find by email
            const email = profile.emails?.[0]?.value;
            if (email) {
              user = await prisma.user.findUnique({ where: { email } });
              if (user) {
                // Link GitHub account
                user = await prisma.user.update({
                  where: { id: user.id },
                  data: { githubId: profile.id },
                });
              }
            }
          }
          
          if (!user) {
            // Create new user
            user = await prisma.user.create({
              data: {
                githubId: profile.id,
                email: profile.emails?.[0]?.value || `github_${profile.id}@placeholder.com`,
                name: profile.displayName || profile.username || 'GitHub User',
                avatar: profile.photos?.[0]?.value,
              },
            });
          }
          
          return done(null, user);
        } catch (error) {
          return done(error as Error);
        }
      }
    )
  );
}

// Google OAuth Strategy
if (config.google.clientId && config.google.clientSecret) {
  passport.use(
    new GoogleStrategy(
      {
        clientID: config.google.clientId,
        clientSecret: config.google.clientSecret,
        callbackURL: config.google.callbackUrl,
        scope: ['profile', 'email'],
      },
      async (_accessToken, _refreshToken, profile, done) => {
        try {
          // Find or create user
          let user = await prisma.user.findUnique({
            where: { googleId: profile.id },
          });
          
          if (!user) {
            // Try to find by email
            const email = profile.emails?.[0]?.value;
            if (email) {
              user = await prisma.user.findUnique({ where: { email } });
              if (user) {
                // Link Google account
                user = await prisma.user.update({
                  where: { id: user.id },
                  data: { googleId: profile.id },
                });
              }
            }
          }
          
          if (!user) {
            // Create new user
            user = await prisma.user.create({
              data: {
                googleId: profile.id,
                email: profile.emails?.[0]?.value || `google_${profile.id}@placeholder.com`,
                name: profile.displayName || 'Google User',
                avatar: profile.photos?.[0]?.value,
              },
            });
          }
          
          return done(null, user);
        } catch (error) {
          return done(error as Error);
        }
      }
    )
  );
}

export default passport;
