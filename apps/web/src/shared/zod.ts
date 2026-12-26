import { z } from 'zod';

// The site's security policy forbids code made from text, which zod would otherwise try to use.
z.config({ jitless: true });
