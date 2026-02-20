const http = require('http');

const data = JSON.stringify({
    topic: 'Benefits of Regular Cholesterol Screening for Heart Health',
    generateImages: false
});

const options = {
    hostname: 'localhost',
    port: 3500,
    path: '/api/blog/generate',
    method: 'POST',
    headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(data)
    }
};

console.log('Sending blog generation request...');
console.log('Topic:', JSON.parse(data).topic);
console.log('Waiting for response (this may take 60-120 seconds)...\n');

const req = http.request(options, (res) => {
    let body = '';
    res.on('data', chunk => body += chunk);
    res.on('end', () => {
        try {
            const result = JSON.parse(body);
            if (result.success) {
                const blog = typeof result.data === 'string' ? result.data : result.data.blogContent;
                console.log('=== BLOG GENERATED SUCCESSFULLY ===');
                console.log('Length:', blog.length, 'chars\n');
                
                // Count internal links
                const internalLinks = (blog.match(/href=["'][^"']*myonsitehealthcare[^"']*["']/gi) || []);
                console.log('INTERNAL LINKS:', internalLinks.length);
                internalLinks.forEach((l, i) => {
                    const url = l.match(/href=["']([^"']+)["']/i);
                    console.log('  ' + (i+1) + '.', url ? url[1] : l);
                });
                
                // Count external links  
                const allLinks = (blog.match(/<a\s+href=["'][^"']+["'][^>]*>[^<]+<\/a>/gi) || []);
                const externalLinks = allLinks.filter(link => {
                    const hrefMatch = link.match(/href=["']([^"']+)["']/i);
                    if (!hrefMatch) return false;
                    const href = hrefMatch[1].toLowerCase();
                    return !href.includes('myonsitehealthcare') && href.startsWith('http');
                });
                console.log('\nEXTERNAL LINKS:', externalLinks.length);
                externalLinks.forEach((l, i) => {
                    const url = l.match(/href=["']([^"']+)["']/i);
                    const anchor = l.match(/>([^<]+)</);
                    console.log('  ' + (i+1) + '.', (url ? url[1] : ''), '-', (anchor ? anchor[1] : ''));
                });
                
                // Count brand mentions
                const brandMentions = (blog.match(/myOnsite/gi) || []).length;
                console.log('\nBRAND MENTIONS:', brandMentions, '(target: 4-6)');
                console.log(brandMentions >= 4 && brandMentions <= 6 ? '  PASS' : '  FAIL - out of range');
                
                // Check for leaked SERP data
                const serpPatterns = [
                    'RELATED TOPICS PEOPLE SEARCH FOR',
                    'REAL QUESTIONS PEOPLE ASK',
                    'People Also Ask',
                    'RESEARCH DATA TO WEAVE',
                    'RESEARCH INTEGRATION'
                ];
                let serpLeakFound = false;
                for (const pattern of serpPatterns) {
                    if (blog.includes(pattern)) {
                        console.log('\nSERP LEAK FOUND:', pattern);
                        serpLeakFound = true;
                    }
                }
                console.log('\nSERP DATA LEAK:', serpLeakFound ? 'YES - PROBLEM!' : 'No leak detected - PASS');
                
                // Summary
                console.log('\n=== TEST SUMMARY ===');
                console.log('Internal links:', internalLinks.length >= 2 ? 'PASS (' + internalLinks.length + ')' : 'FAIL (' + internalLinks.length + ', need 2+)');
                console.log('External links:', externalLinks.length >= 1 ? 'PASS (' + externalLinks.length + ')' : 'FAIL (' + externalLinks.length + ', need 1+)');
                console.log('Brand mentions:', brandMentions >= 4 && brandMentions <= 6 ? 'PASS (' + brandMentions + ')' : 'WARN (' + brandMentions + ', target 4-6)');
                console.log('SERP leak:', !serpLeakFound ? 'PASS' : 'FAIL');
                
            } else {
                console.log('ERROR:', result.error || result.message);
            }
        } catch(e) {
            console.log('Parse error:', e.message);
            console.log('Raw response (first 500):', body.substring(0, 500));
        }
    });
});

req.on('error', (e) => console.log('Request error:', e.message));
req.write(data);
req.end();
