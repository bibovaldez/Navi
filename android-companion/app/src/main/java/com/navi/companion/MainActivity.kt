package com.navi.companion

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import com.navi.companion.routing.RoutingEngine
import com.navi.companion.service.NavigationService
import com.navi.companion.transport.BandTransport
import kotlinx.coroutines.launch

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val routing = RoutingEngine(this)
        val transport = BandTransport(this).apply { connect() }

        setContent {
            MaterialTheme(colorScheme = darkColorScheme(background = Color.Black, primary = Color(0xFF1E90FF))) {
                NaviCompanionScreen(
                    routing = routing,
                    transport = transport,
                    onStartService = {
                        ContextCompat.startForegroundService(this, Intent(this, NavigationService::class.java))
                    }
                )
            }
        }
    }
}

@Composable
fun NaviCompanionScreen(
    routing: RoutingEngine,
    transport: BandTransport,
    onStartService: () -> Unit
) {
    val scope = rememberCoroutineScope()
    val linkState by transport.linkState.collectAsState()
    val transportMode by transport.mode.collectAsState()

    var query by remember { mutableStateOf("") }
    var travelMode by remember { mutableStateOf("drive") }
    var imperial by remember { mutableStateOf(false) }
    var lowBattery by remember { mutableStateOf(false) }
    var statusText by remember { mutableStateOf("Ready · Enter a destination to navigate on Band 10") }
    var results by remember { mutableStateOf<List<RoutingEngine.SearchResult>>(emptyList()) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(Color.Black)
            .padding(20.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Text("NAVI", color = Color.White, fontSize = 26.sp, fontWeight = FontWeight.Bold)
        Text(
            "Band 10: $linkState (${transportMode.name})",
            color = if (linkState == BandTransport.LinkState.CONNECTED) Color(0xFF22C55E) else Color(0xFFF59E0B),
            fontSize = 13.sp
        )

        OutlinedTextField(
            value = query,
            onValueChange = { query = it },
            label = { Text("Search destination") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true
        )

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf("drive" to "Drive", "moto" to "Moto", "bike" to "Bike", "walk" to "Walk").forEach { (id, label) ->
                FilterChip(
                    selected = travelMode == id,
                    onClick = { travelMode = id },
                    label = { Text(label) }
                )
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(
                selected = imperial,
                onClick = { imperial = !imperial },
                label = { Text(if (imperial) "Units: mi/ft" else "Units: km/m") }
            )
            FilterChip(
                selected = lowBattery,
                onClick = { lowBattery = !lowBattery },
                label = { Text(if (lowBattery) "Low-Battery: ON" else "Low-Battery: OFF") }
            )
        }

        Button(
            onClick = {
                scope.launch {
                    statusText = "Searching..."
                    results = routing.searchDestination(query)
                    statusText = if (results.isEmpty()) "No destinations found" else "Select a destination below"
                }
            },
            modifier = Modifier.fillMaxWidth(),
            shape = RoundedCornerShape(10.dp)
        ) {
            Text("Search Destination")
        }

        Text(statusText, color = Color(0xFF8E96A4), fontSize = 13.sp)

        results.forEach { item ->
            Card(
                onClick = {
                    onStartService()
                    statusText = "Navigating to ${item.label} ($travelMode) · Streaming to Band 10"
                },
                colors = CardDefaults.cardColors(containerColor = Color(0xFF11141B)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(item.label, color = Color.White, modifier = Modifier.padding(14.dp), fontSize = 15.sp)
            }
        }
    }
}
