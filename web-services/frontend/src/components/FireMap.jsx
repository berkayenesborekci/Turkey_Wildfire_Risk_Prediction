import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { analyzePoint, fetchModelInfo } from '../api'
import { getRiskLevel } from '../helpers/fireRisk'
import { getAddressFromCoords, getWeatherData } from '../helpers/ReverseGeocoding'
import { defaultModelDate } from '../helpers/modelDate'
import FireDetailsDrawer from './fire-map/FireDetailsDrawer'
import FireInfoCard from './fire-map/FireInfoCard'
import MapView from './fire-map/MapView'

export default function FireMap({ province = null }) {
  const [selectedPoint, setSelectedPoint] = useState(null)
  const [selectedFire, setSelectedFire] = useState(null)
  const [activeDetail, setActiveDetail] = useState(0)
  const [modelDate, setModelDate] = useState('')

  const analysis = useMutation({
    mutationFn: ({ lat, lng, date }) => analyzePoint(lat, lng, date),
  })
  const modelInfo = useQuery({
    queryKey: ['model-info'],
    queryFn: fetchModelInfo,
    retry: false,
    staleTime: Infinity,
  })
  const selectedDate = modelDate || defaultModelDate(modelInfo.data?.ilkTarih, modelInfo.data?.sonTarih)
  const address = useQuery({
    queryKey: ['address', selectedPoint?.lat, selectedPoint?.lng],
    queryFn: () => getAddressFromCoords(selectedPoint.lat, selectedPoint.lng),
    enabled: selectedPoint !== null,
    retry: false,
    staleTime: 24 * 60 * 60 * 1000,
  })
  const weather = useQuery({
    queryKey: ['weather', selectedPoint?.lat, selectedPoint?.lng],
    queryFn: () => getWeatherData(selectedPoint.lat, selectedPoint.lng),
    enabled: selectedPoint !== null,
    retry: false,
  })

  const backendRisk = Number(analysis.data?.risk)
  const riskScore = Number.isFinite(backendRisk) ? Math.round(backendRisk) : null
  const riskLevel = riskScore === null ? null : getRiskLevel(riskScore)

  function handlePointSelect(point) {
    setSelectedPoint(point)
    setSelectedFire(null)
    setActiveDetail(0)
    analysis.mutate({ ...point, date: selectedDate || undefined })
  }

  function handleFireSelect(fire) {
    setSelectedFire(fire)
    setSelectedPoint(null)
    analysis.reset()
  }

  function handleDateChange(event) {
    const date = event.target.value
    setModelDate(date)
    if (selectedPoint && date) analysis.mutate({ ...selectedPoint, date })
  }

  function closeDetails() {
    setSelectedPoint(null)
    analysis.reset()
  }

  return (
    <div className="map-shell">
      <MapView
        province={province}
        selectedPoint={selectedPoint}
        onPointSelect={handlePointSelect}
        onFireSelect={handleFireSelect}
      />

      {selectedFire && (
        <FireInfoCard fire={selectedFire} onClose={() => setSelectedFire(null)} />
      )}

      {selectedPoint && (
        <FireDetailsDrawer
          selectedPoint={selectedPoint}
          onClose={closeDetails}
          activeDetail={activeDetail}
          onDetailChange={setActiveDetail}
          riskScore={riskScore}
          riskLevel={riskLevel}
          analysis={analysis}
          weather={weather}
          modelInfo={modelInfo}
          selectedDate={selectedDate}
          onDateChange={handleDateChange}
          address={address}
        />
      )}
    </div>
  )
}
