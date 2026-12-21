// swift-tools-version: 6.0
// Swift 6 language mode enables complete concurrency checking.
// The package is Foundation only so it builds and tests on Linux as well as macOS.

import PackageDescription

let package = Package(
    name: "FuelstrideKit",
    platforms: [
        .iOS(.v17),
        // Swift Testing and Observation view models run against the macOS host in CI.
        .macOS(.v14),
    ],
    products: [
        .library(name: "FuelstrideKit", targets: ["FuelstrideKit"]),
        .library(name: "FuelstrideDesign", targets: ["FuelstrideDesign"]),
    ],
    targets: [
        .target(name: "FuelstrideKit"),
        .target(name: "FuelstrideDesign"),
        .testTarget(
            name: "FuelstrideKitTests",
            dependencies: ["FuelstrideKit"],
            resources: [.copy("Fixtures")]
        ),
        .testTarget(name: "FuelstrideDesignTests", dependencies: ["FuelstrideDesign"]),
    ],
    swiftLanguageModes: [.v6]
)
