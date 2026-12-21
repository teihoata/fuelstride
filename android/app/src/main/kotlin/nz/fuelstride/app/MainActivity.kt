package nz.fuelstride.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import nz.fuelstride.app.navigation.FuelstrideApp
import nz.fuelstride.design.FuelstrideTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        setContent {
            FuelstrideTheme {
                FuelstrideApp()
            }
        }
    }
}
