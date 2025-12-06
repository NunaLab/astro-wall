# API Security Guide

## Critical Issue: JWT Token Exposure

### Current Problem

The API endpoint `/api/ipfs/jwt` exposes Pinata JWT credentials to any browser:

```typescript
// VULNERABLE CODE
export async function GET() {
  const pinataJwt = process.env.PINATA_JWT;
  return NextResponse.json({ token: pinataJwt });
}
```

**Risk**: Attacker can:
- Upload content to your Pinata account
- Modify/delete existing pins
- Incur costs
- Poison your IPFS gateway

## Solution 1: Web3.Storage (Recommended)

**Advantages:**
- No long-lived API keys needed
- Built-in rate limiting
- Native Web3 approach
- Free tier available

```bash
npm install web3.storage
```

```typescript
// frontend/src/app/api/upload/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { Web3Storage } from 'web3.storage';

export async function POST(req: NextRequest) {
  try {
    // 1. Validate request
    const { userId, walletAddress } = await validateSession(req);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // 2. Get file from request
    const formData = await req.formData();
    const file = formData.get('file') as File;
    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    // 3. Validate file size (max 5MB)
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json(
        { error: 'File too large (max 5MB)' },
        { status: 413 }
      );
    }

    // 4. Upload to Web3.Storage
    const client = new Web3Storage({
      token: process.env.WEB3_STORAGE_TOKEN!,
    });

    const cid = await client.put([file], {
      name: `astro-wall-pixel-${Date.now()}`,
      maxRetries: 3,
    });

    // 5. Log upload for auditing
    console.log(`[IPFS] Uploaded ${file.name} from ${walletAddress}: ${cid}`);

    return NextResponse.json({
      success: true,
      cid,
      url: `https://${cid}.ipfs.w3s.link/${file.name}`,
    });
  } catch (error) {
    console.error('[IPFS] Upload error:', error);
    return NextResponse.json(
      { error: 'Upload failed' },
      { status: 500 }
    );
  }
}

async function validateSession(req: NextRequest): Promise<{ userId: string; walletAddress: string } | null> {
  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return null;

  try {
    const token = authHeader.replace('Bearer ', '');
    const decoded = verifyJWT(token);
    return decoded;
  } catch {
    return null;
  }
}
```

**Environment Setup:**
```bash
# .env.local
WEB3_STORAGE_TOKEN=eyJ...your_token_here
```

## Solution 2: Server-Side JWT Generation (If using Pinata)

Generate short-lived tokens (15 minutes) on the server:

```bash
npm install jsonwebtoken
```

```typescript
// frontend/src/app/api/ipfs/upload/route.ts
import { NextRequest, NextResponse } from 'next/server';
import jwt from 'jsonwebtoken';

export async function POST(req: NextRequest) {
  try {
    // 1. Validate authentication
    const authHeader = req.headers.get('Authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return NextResponse.json({ error: 'Missing authorization' }, { status: 401 });
    }

    const userToken = authHeader.slice(7);
    const user = await verifyUserToken(userToken);
    if (!user) {
      return NextResponse.json({ error: 'Invalid token' }, { status: 401 });
    }

    // 2. Get file
    const formData = await req.formData();
    const file = formData.get('file') as File;
    if (!file) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }

    // 3. Validate file size
    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: 'File too large' }, { status: 413 });
    }

    // 4. Generate short-lived JWT (15 minutes)
    const pinataJwt = generatePinataJWT();

    // 5. Upload to Pinata (server-side only)
    const uploadFormData = new FormData();
    uploadFormData.append('file', file);
    uploadFormData.append('pinataMetadata', JSON.stringify({
      name: file.name,
      keyvalues: {
        project: 'astro-wall',
        userId: user.id,
        uploadedAt: new Date().toISOString(),
      },
    }));

    const uploadResponse = await fetch(
      'https://api.pinata.cloud/pinning/pinFileToIPFS',
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${pinataJwt}` },
        body: uploadFormData,
      }
    );

    if (!uploadResponse.ok) {
      throw new Error('Pinata upload failed');
    }

    const result = await uploadResponse.json();
    const cid = result.IpfsHash;

    return NextResponse.json({
      success: true,
      cid,
      url: `https://gateway.pinata.cloud/ipfs/${cid}`,
    });

  } catch (error) {
    console.error('[IPFS] Upload error:', error);
    return NextResponse.json({ error: 'Upload failed' }, { status: 500 });
  }
}

function generatePinataJWT(): string {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    iss: process.env.PINATA_API_KEY,
    sub: process.env.PINATA_API_KEY,
    iat: now,
    exp: now + 15 * 60,
  };
  return jwt.sign(payload, process.env.PINATA_API_SECRET!, {
    algorithm: 'HS256',
  });
}

async function verifyUserToken(token: string): Promise<{ id: string } | null> {
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET!);
    return { id: decoded.sub as string };
  } catch {
    return null;
  }
}
```

**Environment Setup:**
```bash
# .env.local (server-side secrets)
PINATA_API_KEY=your_key_here
PINATA_API_SECRET=your_secret_here
JWT_SECRET=your_jwt_secret_here
```

## Immediate Actions

1. **Delete vulnerable endpoint:**
   ```bash
   rm -f /Users/munay/dev/astro-wall/frontend/src/app/api/ipfs/jwt/route.ts
   ```

2. **Choose and implement solution** (Web3.Storage recommended)

3. **Update frontend IPFS service:**
   - Update `/src/core/services/ipfs.service.ts`
   - Remove references to `/api/ipfs/jwt`
   - Call new `/api/ipfs/upload` endpoint instead

4. **Test thoroughly**

5. **Deploy to staging first**

## Security Checklist

- [ ] Delete /api/ipfs/jwt endpoint
- [ ] Implement new secure upload endpoint
- [ ] Add request authentication
- [ ] Add rate limiting
- [ ] Add input validation
- [ ] Test with invalid requests
- [ ] Deploy to staging
- [ ] Deploy to production

**Timeline**: IMMEDIATE (before any mainnet deployment)
**Priority**: CRITICAL
