/**
 * Demo Test for Blog Generator - Tests 10 Different Topics
 * Monitors all 9 UAT issues without making changes
 * 
 * Run: node backend/demo-test-blogs.js
 */

const axios = require('axios');

const BASE_URL = 'http://localhost:3600';

// 10 Different Test Topics covering various categories
const TEST_TOPICS = [
    {
        id: 1,
        topic: "Mobile Phlebotomy for Seniors: Benefits of At-Home Blood Draws",
        category: "Seniors"
    },
    {
        id: 2,
        topic: "Fasting vs Non-Fasting Blood Tests: What You Need to Know",
        category: "Blood Tests"
    },
    {
        id: 3,
        topic: "How to Prepare for a Lipid Panel Test",
        category: "Test Preparation"
    },
    {
        id: 4,
        topic: "Mobile Phlebotomy for Special Needs Patients",
        category: "Special Needs"
    },
    {
        id: 5,
        topic: "Corporate Wellness Programs: On-Site Blood Screening Benefits",
        category: "Corporate"
    },
    {
        id: 6,
        topic: "Understanding Your Complete Blood Count (CBC) Results",
        category: "Lab Results"
    },
    {
        id: 7,
        topic: "At-Home Blood Draws for Busy Professionals",
        category: "Convenience"
    },
    {
        id: 8,
        topic: "Pediatric Blood Draws: Making It Easier for Children",
        category: "Pediatric"
    },
    {
        id: 9,
        topic: "Diabetes Monitoring: The Importance of Regular Blood Tests",
        category: "Chronic Conditions"
    },
    {
        id: 10,
        topic: "How to Make Veins Bigger for Blood Draw",
        category: "Tips"
    }
];

// Quality checks based on 9 UAT issues
const QUALITY_CHECKS = {
    // Issue 1: Banned intro phrases
    bannedIntroPhrases: [
        "in this guide, we'll explore",
        "this article will explore",
        "let's dive in",
        "what you need to know",
        "in this comprehensive guide",
        "welcome to our guide",
        "are you wondering about",
        "have you ever wondered",
        "in today's fast-paced",
        "in today's world",
        "in today's healthcare"
    ],
    
    // Issue 7: Outdated content
    outdatedPhrases: [
        "pandemic",
        "covid-19",
        "covid",
        "unprecedented times",
        "new normal",
        "since the pandemic"
    ],
    
    // Issue 9: Banned headings
    bannedHeadings: [
        "your path forward",
        "key takeaways",
        "bottom line",
        "in conclusion",
        "final thoughts",
        "wrapping up"
    ],
    
    // Issue 1: Banned AI transitions
    bannedTransitions: [
        "furthermore",
        "moreover",
        "additionally",
        "it's worth noting",
        "firstly",
        "secondly",
        "lastly",
        "to summarize"
    ],
    
    // Issue 5: Incorrect service claims
    incorrectServices: [
        "mammogram",
        "eye exam",
        "x-ray",
        "imaging",
        "mri",
        "ct scan"
    ]
};

// Analyze blog content for quality issues
function analyzeContent(content, topic) {
    const results = {
        topic: topic,
        issues: [],
        passes: [],
        warnings: []
    };
    
    const lowerContent = content.toLowerCase();
    
    // Issue 1: Check for banned intro phrases (excluding topic title)
    let foundBannedIntro = false;
    const lowerTopic = topic.toLowerCase();
    for (const phrase of QUALITY_CHECKS.bannedIntroPhrases) {
        // Skip if the phrase is part of the topic title (false positive)
        if (lowerTopic.includes(phrase)) {
            continue;
        }
        if (lowerContent.includes(phrase)) {
            results.issues.push(`❌ Issue #1: Found banned intro phrase: "${phrase}"`);
            foundBannedIntro = true;
        }
    }
    if (!foundBannedIntro) {
        results.passes.push(`✅ Issue #1: No banned intro phrases`);
    }
    
    // Issue 2 & 3: Check bullet list count
    const bulletMatches = content.match(/<li>/gi) || [];
    const bulletCount = bulletMatches.length;
    const ulMatches = content.match(/<ul>/gi) || [];
    const ulCount = ulMatches.length;
    
    if (bulletCount === 0) {
        results.warnings.push(`⚠️ Issue #2/3: No bullet lists found (should have 2-3)`);
    } else if (ulCount > 4) {
        results.issues.push(`❌ Issue #3: Too many bullet lists: ${ulCount} (max 4)`);
    } else if (ulCount >= 2 && ulCount <= 4) {
        results.passes.push(`✅ Issue #2/3: Bullet lists OK: ${ulCount} lists with ${bulletCount} items`);
    } else {
        results.warnings.push(`⚠️ Issue #2/3: Only ${ulCount} bullet list(s) (target: 2-3)`);
    }
    
    // Issue 4: Check FAQ structure
    const faqSection = lowerContent.includes('frequently asked') || lowerContent.includes('<details>');
    const detailsCount = (content.match(/<details>/gi) || []).length;
    
    if (faqSection && detailsCount >= 5) {
        results.passes.push(`✅ Issue #4: FAQ section present with ${detailsCount} questions`);
    } else if (faqSection && detailsCount > 0) {
        results.warnings.push(`⚠️ Issue #4: FAQ section has only ${detailsCount} questions (target: 5-7)`);
    } else {
        results.issues.push(`❌ Issue #4: No FAQ section found`);
    }
    
    // Issue 5: Check for incorrect service claims
    let incorrectClaims = false;
    for (const service of QUALITY_CHECKS.incorrectServices) {
        // Check if service is mentioned in context of myOnsite providing it
        const pattern = new RegExp(`myonsite.{0,50}${service}|${service}.{0,50}myonsite`, 'i');
        if (pattern.test(content)) {
            results.issues.push(`❌ Issue #5: Potential incorrect service claim: "${service}"`);
            incorrectClaims = true;
        }
    }
    if (!incorrectClaims) {
        results.passes.push(`✅ Issue #5: No incorrect service claims`);
    }
    
    // Issue 6: Check brand mentions
    const brandMentions = (content.match(/myonsite healthcare/gi) || []).length;
    if (brandMentions >= 3 && brandMentions <= 6) {
        results.passes.push(`✅ Issue #6: Brand mentions OK: ${brandMentions} (target: 4-5)`);
    } else if (brandMentions < 3) {
        results.warnings.push(`⚠️ Issue #6: Only ${brandMentions} brand mentions (target: 4-5)`);
    } else {
        results.warnings.push(`⚠️ Issue #6: Too many brand mentions: ${brandMentions} (target: 4-5)`);
    }
    
    // Check brand mention in first 500 chars (early mention)
    const first500 = content.substring(0, 500).toLowerCase();
    if (first500.includes('myonsite')) {
        results.passes.push(`✅ Issue #6: Brand mentioned early in article`);
    } else {
        results.warnings.push(`⚠️ Issue #6: Brand not mentioned in first 500 characters`);
    }
    
    // Issue 7: Check for outdated content
    let foundOutdated = false;
    for (const phrase of QUALITY_CHECKS.outdatedPhrases) {
        if (lowerContent.includes(phrase)) {
            results.issues.push(`❌ Issue #7: Found outdated reference: "${phrase}"`);
            foundOutdated = true;
        }
    }
    if (!foundOutdated) {
        results.passes.push(`✅ Issue #7: No outdated/COVID references`);
    }
    
    // Issue 8: Check internal link placeholders
    const linkPlaceholders = content.match(/\[LINK:[^\]]+\]/g) || [];
    if (linkPlaceholders.length >= 3) {
        results.passes.push(`✅ Issue #8: Link placeholders OK: ${linkPlaceholders.length}`);
    } else if (linkPlaceholders.length > 0) {
        results.warnings.push(`⚠️ Issue #8: Only ${linkPlaceholders.length} link placeholders (target: 3)`);
    } else {
        results.issues.push(`❌ Issue #8: No link placeholders found`);
    }
    
    // Issue 9: Check for banned headings
    let foundBannedHeading = false;
    for (const heading of QUALITY_CHECKS.bannedHeadings) {
        if (lowerContent.includes(heading)) {
            results.issues.push(`❌ Issue #9: Found banned heading: "${heading}"`);
            foundBannedHeading = true;
        }
    }
    if (!foundBannedHeading) {
        results.passes.push(`✅ Issue #9: No banned headings`);
    }
    
    // Check for banned AI transitions
    let foundBannedTransition = false;
    for (const phrase of QUALITY_CHECKS.bannedTransitions) {
        // Check for word boundaries to avoid false positives
        const regex = new RegExp(`\\b${phrase}\\b`, 'i');
        if (regex.test(content)) {
            results.warnings.push(`⚠️ Bonus: Found AI transition phrase: "${phrase}"`);
            foundBannedTransition = true;
        }
    }
    if (!foundBannedTransition) {
        results.passes.push(`✅ Bonus: No AI transition phrases`);
    }
    
    // Check content length
    if (content.length > 4000) {
        results.passes.push(`✅ Content length OK: ${content.length} chars`);
    } else if (content.length > 2000) {
        results.warnings.push(`⚠️ Content shorter than expected: ${content.length} chars`);
    } else {
        results.issues.push(`❌ Content too short: ${content.length} chars`);
    }
    
    // Check for table
    const hasTable = content.includes('<table>');
    if (hasTable) {
        results.passes.push(`✅ Table present for comparisons`);
    } else {
        results.warnings.push(`⚠️ No table found (recommended for comparisons)`);
    }
    
    // Check brand phrasing variety
    const atPattern = (content.match(/at myonsite healthcare,?\s+we/gi) || []).length;
    const ourPattern = (content.match(/our myonsite|our.{0,20}team/gi) || []).length;
    const possessivePattern = (content.match(/myonsite healthcare's/gi) || []).length;
    
    if (atPattern > 2) {
        results.warnings.push(`⚠️ Issue #9: "At myOnsite Healthcare, we..." used ${atPattern} times (max 2)`);
    }
    
    return results;
}

// Generate blog via API
async function generateBlog(topic) {
    try {
        console.log(`\n📝 Generating blog for: "${topic.topic}"`);
        
        const response = await axios.post(`${BASE_URL}/api/blog/generate`, {
            topic: topic.topic,
            blogLength: 'medium',
            keypoints: [],
            keywords: [],
            context: '',
            facts: ''
        }, {
            timeout: 180000 // 3 minutes
        });
        
        // Response structure: { success: true, data: blogContent }
        if (response.data && response.data.success && response.data.data) {
            const blogContent = response.data.data;
            // blogContent can be string or object with content property
            const content = typeof blogContent === 'string' ? blogContent : (blogContent.content || blogContent.html || JSON.stringify(blogContent));
            return {
                success: true,
                content: content,
                topic: topic
            };
        } else {
            return {
                success: false,
                error: response.data?.error || 'No blog content in response',
                topic: topic
            };
        }
    } catch (error) {
        return {
            success: false,
            error: error.response?.data?.error || error.message,
            topic: topic
        };
    }
}

// Main test function
async function runDemoTests() {
    console.log('═'.repeat(70));
    console.log('🧪 DEMO BLOG GENERATOR TEST - 10 TOPICS');
    console.log('═'.repeat(70));
    console.log(`\nTesting against ${TEST_TOPICS.length} different topics...`);
    console.log('This will monitor for all 9 UAT issues WITHOUT making changes.\n');
    
    const allResults = [];
    let passCount = 0;
    let failCount = 0;
    let warningCount = 0;
    
    for (const topic of TEST_TOPICS) {
        console.log('\n' + '─'.repeat(70));
        console.log(`\n📌 TEST ${topic.id}/10: ${topic.category}`);
        console.log(`   Topic: "${topic.topic}"`);
        
        const blogResult = await generateBlog(topic);
        
        if (!blogResult.success) {
            console.log(`\n❌ FAILED TO GENERATE: ${blogResult.error}`);
            failCount++;
            allResults.push({
                topic: topic,
                success: false,
                error: blogResult.error
            });
            continue;
        }
        
        console.log(`\n✅ Blog generated successfully (${blogResult.content.length} chars)`);
        
        // Analyze content
        const analysis = analyzeContent(blogResult.content, topic.topic);
        
        console.log('\n📊 QUALITY ANALYSIS:');
        
        // Print passes
        if (analysis.passes.length > 0) {
            console.log('\n   PASSES:');
            analysis.passes.forEach(p => console.log(`   ${p}`));
        }
        
        // Print warnings
        if (analysis.warnings.length > 0) {
            console.log('\n   WARNINGS:');
            analysis.warnings.forEach(w => console.log(`   ${w}`));
            warningCount += analysis.warnings.length;
        }
        
        // Print issues
        if (analysis.issues.length > 0) {
            console.log('\n   ISSUES FOUND:');
            analysis.issues.forEach(i => console.log(`   ${i}`));
            failCount++;
        } else {
            passCount++;
        }
        
        allResults.push({
            topic: topic,
            success: true,
            analysis: analysis,
            hasIssues: analysis.issues.length > 0
        });
        
        // Small delay between requests
        await new Promise(resolve => setTimeout(resolve, 2000));
    }
    
    // Final Summary
    console.log('\n' + '═'.repeat(70));
    console.log('📋 FINAL TEST SUMMARY');
    console.log('═'.repeat(70));
    
    console.log(`\n📊 OVERALL RESULTS:`);
    console.log(`   ✅ Passed: ${passCount}/${TEST_TOPICS.length}`);
    console.log(`   ❌ Failed/Issues: ${failCount}/${TEST_TOPICS.length}`);
    console.log(`   ⚠️ Total Warnings: ${warningCount}`);
    
    // Issue-by-issue summary
    console.log('\n📈 ISSUE-BY-ISSUE SUMMARY:');
    
    const issueSummary = {
        issue1: { pass: 0, fail: 0, name: 'Generic AI Intros' },
        issue2_3: { pass: 0, fail: 0, name: 'Bullet List Usage' },
        issue4: { pass: 0, fail: 0, name: 'FAQ Structure' },
        issue5: { pass: 0, fail: 0, name: 'Service Claims' },
        issue6: { pass: 0, fail: 0, name: 'Brand Integration' },
        issue7: { pass: 0, fail: 0, name: 'Outdated Content' },
        issue8: { pass: 0, fail: 0, name: 'Link Placeholders' },
        issue9: { pass: 0, fail: 0, name: 'Repeated Phrasing' }
    };
    
    allResults.forEach(r => {
        if (r.success && r.analysis) {
            // Count passes and fails for each issue
            r.analysis.passes.forEach(p => {
                if (p.includes('Issue #1')) issueSummary.issue1.pass++;
                if (p.includes('Issue #2') || p.includes('Issue #3')) issueSummary.issue2_3.pass++;
                if (p.includes('Issue #4')) issueSummary.issue4.pass++;
                if (p.includes('Issue #5')) issueSummary.issue5.pass++;
                if (p.includes('Issue #6')) issueSummary.issue6.pass++;
                if (p.includes('Issue #7')) issueSummary.issue7.pass++;
                if (p.includes('Issue #8')) issueSummary.issue8.pass++;
                if (p.includes('Issue #9')) issueSummary.issue9.pass++;
            });
            r.analysis.issues.forEach(i => {
                if (i.includes('Issue #1')) issueSummary.issue1.fail++;
                if (i.includes('Issue #2') || i.includes('Issue #3')) issueSummary.issue2_3.fail++;
                if (i.includes('Issue #4')) issueSummary.issue4.fail++;
                if (i.includes('Issue #5')) issueSummary.issue5.fail++;
                if (i.includes('Issue #6')) issueSummary.issue6.fail++;
                if (i.includes('Issue #7')) issueSummary.issue7.fail++;
                if (i.includes('Issue #8')) issueSummary.issue8.fail++;
                if (i.includes('Issue #9')) issueSummary.issue9.fail++;
            });
        }
    });
    
    Object.entries(issueSummary).forEach(([key, data]) => {
        const total = data.pass + data.fail;
        const rate = total > 0 ? Math.round((data.pass / total) * 100) : 0;
        const icon = data.fail === 0 ? '✅' : (rate >= 80 ? '⚠️' : '❌');
        console.log(`   ${icon} ${data.name}: ${data.pass}/${total} passed (${rate}%)`);
    });
    
    // Overall verdict
    const overallPassRate = Math.round((passCount / TEST_TOPICS.length) * 100);
    console.log('\n' + '═'.repeat(70));
    if (overallPassRate >= 90) {
        console.log('🎉 OVERALL VERDICT: EXCELLENT - System is working well!');
    } else if (overallPassRate >= 70) {
        console.log('✅ OVERALL VERDICT: GOOD - Minor issues to address');
    } else if (overallPassRate >= 50) {
        console.log('⚠️ OVERALL VERDICT: NEEDS IMPROVEMENT - Several issues found');
    } else {
        console.log('❌ OVERALL VERDICT: FAILING - Major issues need fixing');
    }
    console.log(`   Pass Rate: ${overallPassRate}%`);
    console.log('═'.repeat(70));
    
    return allResults;
}

// Run the tests
runDemoTests()
    .then(results => {
        console.log('\n✨ Demo testing completed!');
        process.exit(0);
    })
    .catch(error => {
        console.error('\n💥 Test failed:', error.message);
        process.exit(1);
    });

