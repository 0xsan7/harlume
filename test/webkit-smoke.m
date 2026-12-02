// Optional macOS smoke test using the system WebKit and a nonpersistent data store.
#import <Cocoa/Cocoa.h>
#import <WebKit/WebKit.h>

@interface HarlumeSmoke : NSObject <WKNavigationDelegate>
@property(strong) WKWebView *web;
@property(copy) NSString *capture;
@end

@implementation HarlumeSmoke
- (void)webView:(WKWebView *)webView didFinishNavigation:(WKNavigation *)navigation {
    NSString *check =
        @"const get = id => document.getElementById(id);"
        "const dt = new DataTransfer();"
        "dt.items.add(new File([capture], 'CANARY_FILENAME.har'));"
        "get('capture').files = dt.files;"
        "get('capture').dispatchEvent(new Event('change'));"
        "for (let i = 0; i < 100 && get('copy').disabled; i++) await new Promise(r => setTimeout(r,20));"
        "const imported = get('preview').textContent;"
        "if (!imported.includes('candidate follow-up HTTP 200') || /CANARY_|example\\.test/.test(imported + document.body.innerText)"
        " || get('preview').childElementCount || get('capture').files.length) throw Error('HAR import or allowlist mismatch');"
        "const expectations = {loop:'inferred follow-ups',success:'candidate follow-up HTTP 200',truncated:'ambiguous'};"
        "for (const [demo, expected] of Object.entries(expectations)) {"
        " get('example').value = demo; get('demo').click();"
        " if (!get('preview').textContent.includes(expected) || get('example-source').hidden) throw Error('Synthetic demo mismatch');"
        "}"
        "Object.defineProperty(navigator,'clipboard',{value:undefined});"
        "get('copy').click();"
        "if (!get('share').open || getSelection().toString() !== get('preview').textContent) throw Error('Clipboard fallback mismatch');"
        "get('reset').click();"
        "if (!get('copy').disabled || get('preview').textContent || get('empty').hidden) throw Error('Reset mismatch');"
        "return navigator.userAgent;";
    [webView callAsyncJavaScript:check arguments:@{@"capture": self.capture} inFrame:nil
                  inContentWorld:WKContentWorld.pageWorld completionHandler:^(id result, NSError *error) {
        if (error) {
            NSLog(@"Harlume WebKit smoke failed: %@", error.localizedDescription);
            exit(1);
        }
        NSLog(@"Harlume WebKit smoke passed: import, allowlist, 3 demos, copy fallback and reset (%@)", result);
        exit(0);
    }];
}
@end

int main(int argc, const char **argv) {
    @autoreleasepool {
        if (argc != 2) {
            fprintf(stderr, "Usage: webkit-smoke /absolute/path/to/harlume\n");
            return 2;
        }
        [NSApplication sharedApplication];
        [NSApp setActivationPolicy:NSApplicationActivationPolicyProhibited];
        HarlumeSmoke *smoke = [HarlumeSmoke new];
        NSString *dir = [NSString stringWithUTF8String:argv[1]];
        smoke.capture = [NSString stringWithContentsOfFile:[dir stringByAppendingPathComponent:@"fixtures/canaries.har"]
                                                 encoding:NSUTF8StringEncoding error:nil];
        if (!smoke.capture) {
            fprintf(stderr, "Could not read the synthetic canary fixture\n");
            return 2;
        }

        WKWebViewConfiguration *config = [WKWebViewConfiguration new];
        config.websiteDataStore = WKWebsiteDataStore.nonPersistentDataStore;
        smoke.web = [[WKWebView alloc] initWithFrame:NSMakeRect(0, 0, 850, 700) configuration:config];
        smoke.web.navigationDelegate = smoke;
        NSURL *html = [NSURL fileURLWithPath:[dir stringByAppendingPathComponent:@"Harlume.html"]];
        [smoke.web loadFileURL:html allowingReadAccessToURL:html];
        dispatch_after(dispatch_time(DISPATCH_TIME_NOW, 12 * NSEC_PER_SEC), dispatch_get_main_queue(), ^{
            fprintf(stderr, "WebKit smoke timed out\n");
            exit(1);
        });
        [NSApp run];
    }
}
