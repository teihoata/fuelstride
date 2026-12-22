import Foundation
import Testing
import UIKit
@testable import Fuelstride

@Suite struct ReleaseReadinessTests {
    @Test func privacyManifestDeclaresRequiredReasonsAndHealthData() throws {
        let url = try #require(Bundle.main.url(forResource: "PrivacyInfo", withExtension: "xcprivacy"))
        let data = try Data(contentsOf: url)
        let plist = try #require(
            try PropertyListSerialization.propertyList(from: data, format: nil) as? [String: Any]
        )
        #expect(plist["NSPrivacyTracking"] as? Bool == false)
        let domains = try #require(plist["NSPrivacyTrackingDomains"] as? [String])
        #expect(domains.isEmpty)

        let apiTypes = try #require(plist["NSPrivacyAccessedAPITypes"] as? [[String: Any]])
        #expect(apiTypes.count == 1)
        #expect(apiTypes.first?["NSPrivacyAccessedAPIType"] as? String == "NSPrivacyAccessedAPICategoryUserDefaults")
        let reasons = try #require(apiTypes.first?["NSPrivacyAccessedAPITypeReasons"] as? [String])
        #expect(reasons == ["CA92.1"])

        let collected = try #require(plist["NSPrivacyCollectedDataTypes"] as? [[String: Any]])
        let names = collected.compactMap { $0["NSPrivacyCollectedDataType"] as? String }
        #expect(names.contains("NSPrivacyCollectedDataTypeHealth"))
        #expect(names.contains("NSPrivacyCollectedDataTypeFitness"))
        #expect(names.contains("NSPrivacyCollectedDataTypeEmailAddress"))
        #expect(names.contains("NSPrivacyCollectedDataTypePhotosorVideos"))
        for entry in collected {
            #expect(entry["NSPrivacyCollectedDataTypeTracking"] as? Bool == false)
            #expect(entry["NSPrivacyCollectedDataTypeLinked"] as? Bool == true)
            let purposes = entry["NSPrivacyCollectedDataTypePurposes"] as? [String] ?? []
            #expect(purposes == ["NSPrivacyCollectedDataTypePurposeAppFunctionality"])
        }
    }

    @Test func bundledInfoPlistHasAccurateUsageStringsAndLaunchScreen() throws {
        let info = try #require(Bundle.main.infoDictionary)
        let healthRead = try #require(info["NSHealthShareUsageDescription"] as? String)
        #expect(healthRead.contains("reads"))
        #expect(healthRead.contains("workouts"))
        #expect(info["NSHealthUpdateUsageDescription"] == nil)
        let camera = try #require(info["NSCameraUsageDescription"] as? String)
        #expect(!camera.isEmpty)
        #expect(info["ITSAppUsesNonExemptEncryption"] as? Bool == false)
        #expect(info["UILaunchStoryboardName"] as? String == "LaunchScreen")
        // The launch art: the chevron over the dawn field.
        #expect(UIImage(named: "LaunchField", in: .main, compatibleWith: nil) != nil)
        #expect(UIImage(named: "LaunchMark", in: .main, compatibleWith: nil) != nil)
        #expect(info["CFBundleShortVersionString"] is String)
        #expect(info["CFBundleVersion"] is String)
    }

    @Test func accessibilityOverridesFollowSystemUnlessExplicitlySet() {
        let system = AccessibilityOverrides.system
        #expect(system.reduceMotion(system: false) == false)
        #expect(system.reduceMotion(system: true) == true)
        #expect(system.reduceTransparency(system: false) == false)
        #expect(system.reduceTransparency(system: true) == true)

        let forced = AccessibilityOverrides(reduceMotion: true, reduceTransparency: true)
        #expect(forced.reduceMotion(system: false))
        #expect(forced.reduceTransparency(system: false))
        let off = AccessibilityOverrides(reduceMotion: false, reduceTransparency: false)
        #expect(!off.reduceMotion(system: true))
        #expect(!off.reduceTransparency(system: true))
    }
}
